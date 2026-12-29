import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { preview } from '../src/qa.mjs'
import { setGoal, readDocument } from '../src/config.mjs'
import { storagePlan } from '../src/storage.mjs'

test('storage defaults, settings and unsupported combinations', () => {
  const doc = readDocument(
    setGoal('framework = vanilla\n', {
      database: 'indexeddb',
      infrastructure: 'static',
    }),
    'intent.md',
  )
  assert.equal(doc.settings.database, 'indexeddb')
  assert.equal(doc.settings.infrastructure, 'static')
  assert.throws(() =>
    setGoal('', { database: 'sqlite', infrastructure: 'static' }),
  )
  assert.throws(() => setGoal('', { database: 'invalid' }))
  assert.equal(
    storagePlan({ database: 'none', framework: 'react' }).database,
    'none',
  )
  assert.equal(
    storagePlan({ database: 'auto', infrastructure: 'auto' }).database,
    'sqlite',
  )
})
test('local data persists across previews, is isolated from QA, and stays outside the app', async (t) => {
  const tmp = mkdtempSync(
    join(process.env.SCRATCH_DIR || tmpdir(), 'if-store-'),
  )
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const root = join(tmp, 'project')
  execFileSync(process.execPath, [resolve('bin/create.mjs'), root])
  let server
  const request = async (action, key = 'cart', value, origin) => {
    const base = 'http://127.0.0.1:' + server.port
    return fetch(base + '/__intentframe/store', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-IntentFrame-Store': '1',
        Origin: origin || base,
      },
      body: JSON.stringify({ action, key, value }),
    })
  }
  const read = async () => (await (await request('get')).json()).value
  try {
    server = await preview(root, 'vanilla')
    const file = join(root, '.intentframe/data/app.sqlite')
    assert.equal(
      (await request('set', 'cart', [], 'http://example.org')).status,
      403,
    )
    assert.equal((await request('set', '../invalid', 1)).status, 400)
    assert.equal((await request('set', 'cart', 'x'.repeat(270000))).status, 413)
    assert.ok(!existsSync(file))
    assert.equal((await request('set', 'cart', ['피자'])).status, 200)
    assert.deepEqual(await read(), ['피자'])
    assert.ok(existsSync(file))
    assert.equal(
      readFileSync(join(root, '.intentframe/data/.gitignore'), 'utf8').trim(),
      '*',
    )
    server.close()
    server = await preview(root, 'vanilla', true)
    assert.equal(await read(), null)
    assert.equal((await request('set', 'cart', ['test'])).status, 200)
    assert.deepEqual(await read(), ['test'])
    server.close()
    server = await preview(root, 'vanilla')
    assert.deepEqual(await read(), ['피자'])
    assert.equal((await request('remove')).status, 200)
    assert.equal(await read(), null)
  } finally {
    server?.close()
  }
})
