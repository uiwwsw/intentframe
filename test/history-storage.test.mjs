import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from '../src/guard.mjs'
import { historyStorage } from '../src/history-storage.mjs'
test('history and QA bytes are counted without pruning versions', (t) => {
  const root = fs.mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const check = (limit) =>
    historyStorage(root, [{ qa: {}, id: 'routes' }], limit)
  assert.equal(check().limitMB, 1024)
  assert.equal(fs.existsSync(join(root, '.intentframe')), false)
  const h = join(root, '.intentframe/qa/history', hash('routes'))
  const v = join(root, 'routes/history')
  fs.mkdirSync(h, { recursive: true })
  fs.mkdirSync(v, { recursive: true })
  const file = join(h, hash('sample'))
  fs.writeFileSync(join(v, 'v001.md'), 'abc')
  fs.writeFileSync(file, 'a')
  fs.symlinkSync(file, join(h, 'link'))
  assert.equal(check().bytes, 4)
  fs.truncateSync(file, 100 * 1024 * 1024)
  assert.equal(check(100).warning, true)
  assert.equal(check().warning, true)
  assert.equal(check(0).warning, false)
  assert.equal(check().warning, false)
  assert.throws(() => check(-1))
  assert.equal(fs.readFileSync(join(v, 'v001.md'), 'utf8'), 'abc')
})
