import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  appendFileSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { state } from '../src/studio.mjs'
import { decide, reportFor } from '../src/tracking.mjs'
import { event } from '../src/history.mjs'
import { respond } from '../src/mcp.mjs'
function fixture(t) {
  const base = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'review-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, 'app')
  execFileSync(process.execPath, [
    resolve('bin/create.mjs'),
    root,
    '--agent',
    'claude',
  ])
  const cli = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ['.intentframe/bin/intent.mjs', ...args], {
        cwd: root,
        encoding: 'utf8',
      }),
    )
  const page = () => state(root, true).nodes.find((n) => n.qa)
  const item = () => page().verification.items[0]
  function change(kind, value, note) {
    const { id, token } = item()
    decide(root, page(), { kind, value, note, item: id, token })
  }
  return { root, cli, page, item, change }
}
test('stable ID and evidence survive command restarts, edits invalidate decisions, MCP is scoped', (t) => {
  const { cli, root, page, item, change } = fixture(t)
  const [first] = cli('requirements')
  assert.match(first.id, /^REQ-/)
  assert.equal(cli('implement', first.id).executed, false)
  assert.equal(cli('fix', first.id).executed, false)
  assert.equal(cli('report').remaining, cli('requirements').length)
  assert.ok(page().candidates.some((c) => c.label === 'Show Next Steps'))
  assert.throws(() => change('approve', true))
  assert.throws(() => change('confirm', true))
  change('implementation', 'partial')
  assert.equal(item().implementation, 'partial')
  change('confirm', true, '버튼 동작 확인')
  assert.equal(item().status, 'unknown')
  assert.equal(item().confirmed, true)
  assert.equal(item().approved, false)
  change('approve', true)
  assert.equal(cli('report').approved, 1)
  assert.ok(cli('status', '--unverified').some((i) => i.id === first.id))
  assert.ok(!cli('status', '--remaining').some((i) => i.id === first.id))
  const get = (args) =>
    JSON.parse(
      respond(root, state, {
        id: 1,
        jsonrpc: '2.0',
        method: 'tools/call',
        params: {
          name: 'get_requirements',
          arguments: { page: 'routes', item: first.id, ...args },
        },
      }).result.content[0].text,
    )
  assert.equal(get({}).items[0].approved, true)
  assert.equal(get({ remaining: true }).items.length, 0)
  const file = join(root, 'routes/page.md')
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace('accessible', 'mobile'),
  )
  const [edited] = cli('requirements')
  assert.equal(edited.id, first.id)
  assert.equal(edited.version, 2)
  assert.equal(edited.approved, false)
  assert.equal(edited.stale, true)
  assert.ok(
    cli('history', first.id).some((r) => r.change?.previous === first.text),
  )
  assert.throws(() =>
    decide(root, page(), {
      kind: 'confirm',
      value: true,
      note: 'old',
      item: first.id,
      token: first.token,
    }),
  )
})
test('verification retains other results and a regression cannot be approved even after confirmation', (t) => {
  const { root, cli, page, change, item } = fixture(t)
  const [one, two] = page().verification.items
  function record(i, status) {
    const { verification: v, qa } = page()
    event(root, 'routes', {
      type: 'verification',
      summary: {
        at: new Date().toISOString(),
        version: qa.key,
        key: v.spec,
        fingerprint: v.fingerprint,
        policy: v.policy,
        items: [{ ...i, status, reason: 'fixture' }],
      },
    })
  }
  record(one, 'pass')
  change('approve', true)
  record(two, 'pass')
  assert.equal(item().approved, true)
  assert.equal(reportFor([page()]).passed, 2)
  appendFileSync(join(root, page().fields.owns[0]), '\n')
  assert.equal(item().stale, true)
  assert.equal(item().approved, false)
  record(one, 'fail')
  assert.equal(item().regression, true)
  change('confirm', true, '확인함')
  assert.throws(() => change('approve', true))
  assert.equal(cli('status', '--failed')[0].id, one.id)
  assert.equal(cli('report').regressions, 1)
})

import { saveIntake, markdown } from '../src/intake.mjs'
import { prepareContract } from '../src/contract.mjs'
test('a source and a plan stay intact, accepted outcomes drive tests, edits detach the prior decision', async (t) => {
  const { root, page, cli } = fixture(t)
  const path = join(root, 'routes/page.md')
  const raw = '잔여 좌석을 보여줘\nplan = ./brief.md\n'
  const plan = join(root, 'routes/brief.md')
  writeFileSync(plan, '# 안내\n- 버튼은 날짜 위에 있다\n- 이 버튼 이렇게 해줘')
  writeFileSync(path, raw)
  const { drafts } = page()
  const [one, two, three] = drafts
  assert.equal(two.kind, 'observation')
  assert.equal(three.kind, 'ambiguous')
  assert.throws(() => saveIntake(raw, drafts, [{ ...three, use: 'accept' }]))
  const updated = saveIntake(raw, drafts, [
    { ...one, use: 'accept', expected: '조회 → 42석' },
    { ...two, use: 'reference' },
  ])
  assert.ok(updated.startsWith(raw))
  writeFileSync(path, updated)
  const current = page()
  const accepted = current.verification.items[0]
  assert.equal(accepted.text, '잔여 좌석을 표시한다.')
  assert.equal(accepted.id, one.id)
  assert.equal(accepted.version, 2)
  const contract = await prepareContract(
    root,
    state(root).nodes[0],
    current,
    () => assert.fail('No provider calls'),
    true,
  )
  assert.deepEqual(contract.tests[0].steps, [
    ['click', '조회'],
    ['appears', '42석'],
  ])
  assert.ok(!contract.items.some((i) => i.id === two.id))
  assert.match(markdown([current]), /참고 · 버튼은 날짜 위에 있다/)
  assert.equal(cli('refine').find((r) => r.id === one.id).use, 'accept')
  writeFileSync(
    path,
    updated.replace('잔여 좌석을 보여줘', '잔여 좌석을 숨겨줘'),
  )
  const next = page().verification.items[0]
  assert.equal(next.id, one.id)
  assert.equal(next.version, 3)
  assert.equal(next.expected, undefined)
  assert.equal(next.text, '잔여 좌석을 숨겨줘')
})

import { commitOutline } from '../src/outline-store.mjs'
import { withOutline, normalizePages } from '../src/outline.mjs'

test('tree moves retain checks and approvals, content edits invalidate only the edited item, code changes invalidate both', (t) => {
  const { root, page } = fixture(t)
  const file = join(root, 'routes/page.md')
  const [outline] = normalizePages(
    [
      {
        path: '/',
        title: 'Shop',
        items: ['Pizza', 'Cart'].map((statement) => ({
          statement,
          expected: 'Visible ' + statement,
        })),
      },
    ],
    '/',
    [],
    new Set(),
  )
  writeFileSync(
    file,
    withOutline('Order pizza\n', { ...outline, plan: 'plan', sources: [] }),
  )
  const first = page(),
    v = first.verification
  event(root, first.id, {
    type: 'verification',
    summary: {
      version: first.qa.key,
      key: v.spec,
      fingerprint: v.fingerprint,
      policy: v.policy,
      items: v.items.map((i) => ({ ...i, status: 'pass' })),
    },
  })
  const items = () =>
    page().verification.items.filter((i) => i.origin === 'outline')
  const [pizza, cart] = items()
  decide(root, page(), {
    item: pizza.id,
    token: pizza.token,
    kind: 'approve',
    value: true,
  })
  const save = (edit) => {
    const s = state(root, true),
      n = s.nodes.find((i) => i.qa)
    const clone = structuredClone(n.outline)
    edit(clone.items)
    commitOutline(root, s, n, { key: clone.plan, pages: [clone] })
  }
  save((rows) => rows[1].children.push(rows.shift()))
  assert.deepEqual(
    items().map((i) => i.id),
    [cart.id, pizza.id],
  )
  assert.equal(items()[1].approved, true)
  assert.equal(items()[1].group, 'Shop › Cart')
  assert.ok(items().every((i) => i.status === 'pass'))
  save((rows) => {
    rows[0].expected = 'Updated'
  })
  assert.equal(items()[0].stale, true)
  assert.equal(items()[0].version, 2)
  assert.equal(items()[1].approved, true)
  assert.equal(items()[1].status, 'pass')
  appendFileSync(join(root, page().fields.owns[0]), '\n')
  assert.ok(items().every((i) => i.stale && !i.approved))
})

test('manual first tree keeps the source and rejects a stale page', (t) => {
  const { root } = fixture(t)
  const file = join(root, 'routes/page.md')
  const original = '피자 주문\n'
  writeFileSync(file, original)
  const s = state(root, true),
    n = s.nodes.find((i) => i.qa)
  const request = {
    manual: true,
    key: n.rev,
    pages: [
      {
        path: '/',
        title: '주문',
        items: [{ statement: '담기', expected: '합계' }],
      },
    ],
  }
  assert.throws(() => commitOutline(root, s, n, { ...request, key: 'stale' }))
  commitOutline(root, s, n, request)
  const saved = state(root, true).nodes.find((i) => i.qa)
  assert.ok(saved.text.startsWith(original))
  assert.equal(saved.outline.items[0].statement, '담기')
  assert.equal(saved.sources[0].text, '피자 주문')
  assert.equal(
    saved.verification.items.filter((i) => i.origin === 'user').length,
    0,
  )
})

import { upgrade } from '../src/handoff.mjs'

test('upgrade restores tree assets to existing projects without touching their brief', (t) => {
  const { root } = fixture(t)
  const brief = join(root, 'routes/page.md')
  const original = readFileSync(brief)
  const css = join(root, '.intentframe/src/tree.css')
  rmSync(css)
  assert.ok(upgrade(root, false).files.includes('src/tree.css'))
  upgrade(root, true)
  assert.deepEqual(readFileSync(css), readFileSync('src/tree.css'))
  assert.deepEqual(readFileSync(brief), original)
})

test('scoped create bundles this release and upgrades only known project manifests', (t) => {
  const base = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'scoped-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, 'my-app')
  const cli = resolve('bin/intentframe.mjs')
  execFileSync(process.execPath, [cli, 'create', root, '--template', 'vanilla'])
  const manifest = JSON.parse(readFileSync('package.json'))
  assert.equal(manifest.name, '@uiwwsw/intentframe')
  assert.equal(manifest.bin.intentframe, 'bin/intentframe.mjs')
  const project = JSON.parse(readFileSync(join(root, 'package.json')))
  assert.equal(project.devDependencies[manifest.name], 'file:.intentframe')
  const file = join(root, '.intentframe/package.json')
  const runtime = JSON.parse(readFileSync(file))
  assert.equal(runtime.name, manifest.name)
  assert.equal(runtime.version, manifest.version)
  const scoped = upgrade(root, false)
  assert.equal(scoped.applied, false)
  const output = execFileSync(process.execPath, [cli, 'versions', 'routes'], {
    cwd: root,
  })
  assert.equal(JSON.parse(output)[0].page, 'routes')
  writeFileSync(
    file,
    JSON.stringify({ ...runtime, name: 'create-intentframe' }),
  )
  assert.deepEqual(upgrade(root, false), scoped)
  writeFileSync(file, JSON.stringify({ ...runtime, name: 'other' }))
  assert.throws(() => upgrade(root, true), /생성된 프로젝트/)
})
