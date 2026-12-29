import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { state } from '../src/studio.mjs'
import { archive, event } from '../src/history.mjs'
import { normalizePages, readOutline, withOutline } from '../src/outline.mjs'
import { versionsFor } from '../src/versions.mjs'
import { diffVersions } from '../src/version-diff.mjs'
import { document } from '../src/spec.mjs'

function project(t) {
  const base = mkdtempSync(join(tmpdir(), 'versions-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, 'app')
  execFileSync(process.execPath, ['bin/create.mjs', root])
  const page = () => state(root, true).nodes.find((p) => p.qa)
  const write = (text) => writeFileSync(join(root, 'routes/page.md'), text)
  const versions = () =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ['.intentframe/bin/intent.mjs', 'versions', 'routes'],
        { cwd: root },
      ),
    )
  const file = (n) => join(root, 'routes/history/v00' + n + '.md')
  return { root, page, write, versions, file }
}
function tree() {
  const [page] = normalizePages(
    [
      {
        path: '/',
        title: '장바구니',
        items: ['피자', '수량'].map((statement) => ({
          statement,
          expected: '수량 < 10 & 결제',
        })),
      },
    ],
    '/',
    [],
    new Set(),
  )
  return { ...page, plan: 'first', sources: [] }
}

test('editable Markdown preserves IDs, configuration and nested expectations across legacy conversion', () => {
  const original = '피자 주문\n'
  const outline = tree()
  const legacy = withOutline(original, outline, true)
  const text = withOutline(legacy, readOutline(legacy))
  assert.match(text, /- 피자 <!-- req:/)
  assert.doesNotMatch(text, /intentframe-outline/)
  assert.deepEqual(readOutline(text), outline)
  const changed = text
    .replace('- 피자 ', '- 음식 ')
    .replace('  > 수량', '  > 최대 수량')
  const item = readOutline(changed).items[0]
  assert.equal(item.key, outline.items[0].key)
  assert.equal(item.expected, '최대 수량 < 10 & 결제')
  const typed = text.replace(
    '<!-- /intentframe:tree -->',
    '    - agent = custom\n      > 표시\n<!-- /intentframe:tree -->',
  )
  assert.deepEqual(document(typed), document(original))
  assert.equal(
    readOutline(typed).items[1].children[0].statement,
    'agent = custom',
  )
  assert.throws(() => readOutline(text.replace('  > ', ' ')))
})

test('keep earlier original, immutable complete tree, move, edit and verification on the right revision', (t) => {
  const { root, page, write, versions, file } = project(t)
  const one = withOutline('최초 원문\n', tree())
  write(one)
  const first = page()
  const initial = readFileSync(file(1), 'utf8')
  assert.equal(first.requirementVersion, 1)
  assert.equal(page().requirementVersion, 1)
  const row = first.verification.items[0]
  event(root, 'routes', {
    type: 'verification',
    requirementVersion: 1,
    requirementIdentity: first.requirementIdentity,
    summary: { version: first.qa.key, items: [{ ...row, status: 'pass' }] },
  })
  assert.equal(page().requirementVersion, 1)
  const outline = readOutline(one)
  outline.items[0].children.push(outline.items.pop())
  const two = withOutline(one, outline)
  write(two)
  assert.equal(page().requirementVersion, 2)
  write(two.replace('- 수량 ', '- 수량 변경 '))
  assert.equal(page().requirementVersion, 3)
  write(one)
  const records = versions()
  assert.equal(records.length, 4)
  assert.equal(records[0].runs.length, 1)
  assert.equal(records[3].runs.length, 0)
  assert.equal(records[0].markdown, one)
  assert.equal(records[1].items[0].children[0].text, '수량')
  assert.deepEqual(
    diffVersions(records[0].items, records[1].items).map((x) => x.kind),
    ['move'],
  )
  assert.deepEqual(
    diffVersions(records[0].items, records[2].items).map((x) => x.kind),
    ['edit', 'move'],
  )
  assert.equal(readFileSync(file(1), 'utf8'), initial)
  assert.match(readFileSync(file(2), 'utf8'), /이동 · 수량/)
  assert.equal(page().requirementVersion, 4)
  assert.equal(state(root).revision, state(root, true).revision)
})

test('recover saved legacy briefs once, ignore proposals and link the exact follow-up request', (t) => {
  const { root, page, write, versions, file } = project(t)
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const record = (type, text, extras) =>
    event(root, 'routes', {
      type,
      brief: archive(root, 'routes', text),
      ...extras,
    })
  const old = '메뉴 선택\n'
  const next = withOutline(old, tree(), true)
  record('original', old)
  record('outline-proposal', '폐기한 초안')
  record('outline-saved', next)
  const feedback = record('feedback', next, { message: '버튼을 빨갛게' })
  const current = next + '\nrequirements = 버튼을 빨갛게\n'
  record('saved', current, { request: feedback.key })
  write(current)
  assert.equal(page().requirementVersion, 3)
  const records = versions()
  assert.equal(records[0].original, '메뉴 선택')
  assert.equal(records[1].items[0].text, '피자')
  assert.equal(records[2].request, '버튼을 빨갛게')
  assert.ok(records.every((v) => v.at === new Date(now).toISOString()))
  assert.equal(records[2].markdown, current)
  assert.equal(versions().length, 3)
  assert.equal(readdirSync(join(root, 'routes/history')).length, 3)
  writeFileSync(file(1), 'unexpected edit')
  assert.throws(() => versionsFor(root, page()), /변경 이력/)
  assert.equal(readFileSync(file(1), 'utf8'), 'unexpected edit')
})

test('same file name with different plan contents is a new version, unrelated code is not', (t) => {
  const { root, page, write, versions } = project(t)
  write('주문\nplan = ./design.md\n')
  const path = join(root, 'routes/design.md')
  writeFileSync(path, '빨간 버튼')
  const first = page()
  writeFileSync(join(root, first.fields.owns[0]), '<main>변경</main>')
  assert.equal(page().requirementVersion, 1)
  writeFileSync(path, '파란 버튼')
  const [a, b] = versions()
  assert.equal(a.items[1].text, '빨간 버튼')
  assert.equal(b.items[1].text, '파란 버튼')
  assert.notEqual(a.files[0].digest, b.files[0].digest)
})
