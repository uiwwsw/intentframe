import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { assess } from '../src/reviewer.mjs'
import { repairDecision } from '../src/verdict.mjs'
import { prepareContract } from '../src/contract.mjs'
import { state } from '../src/studio.mjs'

function fixture(t) {
  const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'if-qa-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const root = join(tmp, 'project')
  execFileSync(process.execPath, [
    resolve('bin/create.mjs'),
    root,
    '--agent',
    'custom',
  ])
  return { root, tmp }
}

test('doctor and execution use the same Codex entrypoint outside the project and reject login-only CLIs', (t) => {
  const { root, tmp } = fixture(t)
  const dir = join(tmp, 'npm space', 'node_modules', '@openai', 'codex', 'bin')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'codex.js')
  const check = (path = file, ...args) =>
    spawnSync(
      process.execPath,
      [resolve('bin/intent.mjs'), 'doctor', 'codex', '--json', ...args],
      {
        cwd: root,
        env: { ...process.env, PATH: tmp, INTENTFRAME_CODEX_CLI: path },
        encoding: 'utf8',
      },
    )
  writeFileSync(
    file,
    `if(process.argv.includes('exec'))process.exit(2)
 console.error('Logged in using ChatGPT')`,
  )
  const broken = check()
  assert.equal(broken.status, 1)
  assert.equal(JSON.parse(broken.stdout)[0].usable, false)
  writeFileSync(
    file,
    `if(process.argv.includes('exec')){
   if(!process.argv.includes('--help')||!process.argv.includes('--sandbox')||!process.argv.includes('read-only'))process.exit(3)
 }else console.error('Logged in using ChatGPT')`,
  )
  const good = check(file, '--install')
  assert.equal(good.status, 0, good.stderr)
  const [info] = JSON.parse(good.stdout)
  assert.equal(info.auth, 'ready')
  assert.equal(info.projectAgent, 'custom')
  assert.equal(info.canInstall, false)
  const local = join(root, 'codex')
  writeFileSync(local, 'bad', { mode: 0o755 })
  assert.equal(JSON.parse(check(local).stdout)[0].installed, false)
  assert.equal(check(join(tmp, 'absent'), '--install').status, 1)
})

test('a specific AI failure triggers bounded repair, ambiguity and duplicate verdicts cannot trigger writes', async () => {
  const opts = {
    mode: 'auto',
    reviewer: 'auto',
    autoRepair: true,
    maxRepairAttempts: 1,
  }
  const records = [{ lifecycle: { tests: [{ id: 'sale', status: 'pass' }] } }]
  const fail = {
    id: 'sale',
    status: 'fail',
    reason: '등록 후 판매 완료로 변경할 수 없음',
  }
  for (const [answer, manual, expected] of [
    [[fail], false, 'fail'],
    [[fail, fail], false, 'review'],
    [[{ ...fail, status: 'review' }], false, 'review'],
    [[fail], true, 'review'],
    [[], false, 'review'],
  ]) {
    const items = await assess(
      {
        items: [{ id: 'sale', origin: 'user', manual }],
        tests: [{ id: 'sale' }],
      },
      records,
      opts,
      async () => answer,
      records,
    )
    assert.equal(items[0].status, expected)
    assert.equal(repairDecision(items, opts, 0).retry, expected === 'fail')
    assert.equal(repairDecision(items, opts, 1).retry, false)
  }
})

test('retry only missing assertions, preserve frozen tests, and never call providers during local verification', async (t) => {
  const { root } = fixture(t)
  writeFileSync(join(root, 'routes/page.md'), '중고품 등록\n상품 판매')
  const [project, page] = state(root, true).nodes
  let calls = 0
  const ask = async ({ data }) => {
    calls++
    if (calls === 1) assert.equal(data.length, 2)
    else
      assert.deepEqual(
        data.map((i) => i.text),
        ['상품 판매'],
      )
    return data.map((i) => ({
      id: i.id,
      criteria: [
        {
          title: i.text,
          steps: i.text === '상품 판매' && calls < 3 ? [] : [['show', i.text]],
        },
      ],
    }))
  }
  const partial = await prepareContract(root, project, page, ask)
  assert.equal(calls, 2)
  assert.equal(partial.tests.length, 1)
  assert.equal(
    (await prepareContract(root, project, page, ask, true)).tests.length,
    1,
  )
  assert.equal(calls, 2)
  const complete = await prepareContract(root, project, page, ask)
  assert.equal(complete.tests.length, 2)
  assert.deepEqual(complete.tests[0], partial.tests[0])
  await prepareContract(root, project, page, ask)
  assert.equal(calls, 3)
})
