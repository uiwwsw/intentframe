import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { existsSync, mkdtempSync, rmSync, appendFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { cliRuntime, stopCli } from '../src/cli-runtime.mjs'
import { runAgent, usage } from '../src/agent.mjs'
import { runCli } from '../src/cli-process.mjs'
import { readDocument } from '../src/config.mjs'

test('CLI limit is optional, inherited and can be disabled for one page', () => {
  const defaults = readDocument('', 'intent.md').settings
  assert.equal(defaults.cliTimeoutMinutes, 0)
  const base = readDocument('cliTimeoutMinutes = 45', 'intent.md').settings
  const page = (s) => readDocument(s, 'routes/page.md', base)
  assert.equal(page('').settings.cliTimeoutMinutes, 45)
  assert.equal(page('cliTimeoutMinutes = 0').settings.cliTimeoutMinutes, 0)
  for (const value of ['-1', '1.5', '1m', '10081']) {
    assert.ok(page('cliTimeoutMinutes = ' + value).errors.length)
  }
})

test('CLI separates timeout, output limit and deliberate cancellation', async () => {
  const invoke = (src, options) =>
    runCli(process.execPath, ['-e', src], {
      input: '',
      maxBuffer: 64,
      ...options,
    })
  const timeout = await invoke('setInterval(()=>{},500)', { timeout: 80 })
  assert.equal(timeout.error.code, 'ETIMEDOUT')
  const overflow = await invoke("console.log('x'.repeat(120))")
  assert.equal(overflow.error.code, 'ENOBUFS')
  const events = []
  const success = await invoke("console.log('한글')", {
    timeout: 0,
    onActivity: (...args) => events.push(args),
  })
  assert.equal(success.stdout.trim(), '한글')
  assert.deepEqual(events, [[]])
  const controller = new AbortController()
  const running = invoke("console.log('partial');setInterval(()=>{},1000)", {
    signal: controller.signal,
    onActivity: () => controller.abort(),
    timeout: 5000,
  })
  const result = await running
  assert.equal(result.error.code, 'ABORT_ERR')
  assert.equal(result.stdout, '')
})

test('a stop only affects the current invocation and never applies a late response', async (t) => {
  const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'if-stop-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const root = join(tmp, 'project')
  execFileSync(process.execPath, [
    resolve('bin/create.mjs'),
    root,
    '--agent',
    'custom',
  ])
  const execute = (invoke) =>
    runAgent(root, 'routes', { execute: true, invoke })
  let key
  const proposal = (opts) => ({
    status: 0,
    stdout: JSON.stringify({ files: JSON.parse(opts.input).files }),
  })
  await assert.rejects(
    execute((_, args, opts) => {
      assert.equal(opts.timeout, 0)
      key = cliRuntime(root).key
      opts.onActivity()
      stopCli(root, key)
      return proposal(opts)
    }),
    /중단/,
  )
  assert.equal(usage(root)[0].failure, 'cancelled')
  assert.equal(usage(root)[0].applied, false)
  assert.equal(cliRuntime(root), null)
  assert.ok(!existsSync(join(root, '.intentframe/running')))
  appendFileSync(join(root, 'intent.md'), '\ncliTimeoutMinutes = 8\n')
  const result = await execute(async (_, args, opts) => {
    assert.equal(opts.timeout, 480000)
    assert.equal(cliRuntime(root).minutes, 8)
    assert.throws(() => stopCli(root, key), /종료/)
    assert.equal(opts.signal.aborted, false)
    return proposal(opts)
  })
  assert.ok(result.applied)
  assert.ok(result.durationMs >= 0)
})

test('a running CLI can be stopped from another controller and the lock clears', async (t) => {
  const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'if-live-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const root = join(tmp, 'project')
  execFileSync(process.execPath, [
    resolve('bin/create.mjs'),
    root,
    '--agent',
    'custom',
  ])
  const invoke = (_, args, opts) =>
    runCli(process.execPath, ['-e', 'setInterval(()=>{},500)'], {
      ...opts,
      timeout: 5000,
    })
  const pending = runAgent(root, 'routes', { execute: true, invoke })
  await wait(60)
  const info = cliRuntime(root)
  assert.equal(info.id, 'routes')
  stopCli(root, info.key)
  await assert.rejects(pending, /중단/)
  assert.equal(usage(root).at(-1).failure, 'cancelled')
  assert.equal(cliRuntime(root), null)
})
