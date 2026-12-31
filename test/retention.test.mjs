import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { event, archive, evidence, history } from '../src/history.mjs'
import { hash } from '../src/guard.mjs'
import { manage } from '../src/retention.mjs'
import { historyStorage } from '../src/history-storage.mjs'
import { setup, setupPlan } from '../src/projects.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'intent-retention-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const pages = [
    { id: 'routes', resources: [], qa: { key: 'current' }, variants: [] },
  ]
  const action = (operation, props = {}) =>
    manage(root, pages, { page: 'routes', mode: 'recent', operation, ...props })
  return { root, pages, action }
}

test('only redundant unreferenced PNGs can be removed after a current backup, then restored', (t) => {
  const { root, action } = fixture(t)
  const shots = []
  for (let i = 0; i < 10; i++) {
    const data = Buffer.from('89504e470d0a1a0a0' + i, 'hex')
    shots.push(
      event(root, 'routes', {
        type: 'capture',
        variant: 'same',
        version: i === 0 ? 'current' : 'old',
        actual: archive(root, 'routes', data),
      }),
    )
  }
  event(root, 'routes', {
    type: 'verification',
    records: [shots[1].key],
    summary: { items: [] },
  })
  event(root, 'routes', { type: 'feedback', before: shots[2].actual })
  assert.equal(action('preview', { mode: 'keep' }).entries.length, 0)
  const first = action('preview')
  assert.deepEqual(
    first.entries.map((e) => e.digest),
    [shots[4].actual, shots[3].actual],
  )
  assert.throws(() => action('prune', { token: first.token, confirmed: true }))
  event(root, 'routes', { type: 'decision' })
  assert.throws(() => action('backup', { token: first.token }))
  const { token } = action('preview')
  const { backup } = action('backup', { token })
  const backupHash = hash(JSON.stringify(backup))
  assert.throws(() => action('prune', { token, backupHash }))
  action('prune', { token, backupHash, confirmed: true })
  for (const i of [0, 1, 2, 5, 9])
    assert.ok(evidence(root, 'routes', shots[i].actual))
  assert.throws(() => evidence(root, 'routes', shots[3].actual), {
    code: 'ENOENT',
  })
  assert.throws(() =>
    action('restore', {
      confirmed: true,
      backup: {
        id: 'routes',
        files: [{ digest: shots[3].actual, data: 'AA==' }],
      },
    }),
  )
  action('restore', { confirmed: true, backup })
  assert.equal(hash(evidence(root, 'routes', shots[3].actual)), shots[3].actual)
})

test('version alerts are persisted and never delete versions', (t) => {
  const { root, pages } = fixture(t)
  const dir = join(root, 'routes/history')
  mkdirSync(dir, { recursive: true })
  for (let i = 0; i < 10; i++) writeFileSync(join(dir, 'v00' + i + '.md'), 'v')
  assert.equal(historyStorage(root, pages, 0, 10).warning, true)
  assert.equal(historyStorage(root, pages).versions, 10)
  assert.equal(historyStorage(root, pages, 0, 0).warning, false)
  assert.throws(() => historyStorage(root, pages, 0, 2))
})

for (const imported of [false, true])
  test(
    'Git projection excludes sensitive material and requires review for notes, imported=' +
      imported,
    (t) => {
      const { root, action } = fixture(t)
      const git = (...args) =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8' })
      git('init', '-q')
      if (imported)
        writeFileSync(join(root, 'index.html'), '<body>market</body>')
      setup(root, setupPlan(root).signature, undefined, { agent: 'codex' })
      const ignore = join(root, '.gitignore')
      writeFileSync(ignore, 'local.*\n')
      event(root, 'routes', {
        type: 'feature-review',
        kind: '기획',
        item: 'REQ-123456789abc',
        note: '11번째 주문 차단',
        status: 'changes',
      })
      event(root, 'routes', {
        type: 'feature-review',
        kind: '디자인',
        note: 'hello@example.com',
      })
      const preview = action('preview')
      assert.equal(preview.notes.length, 1)
      assert.equal(preview.records[0].review, '디자인')
      assert.equal(
        preview.records.some((r) => r.excerpt),
        false,
      )
      assert.throws(() => action('share', preview.notes[0]))
      action('share', { ...preview.notes[0], confirmed: true })
      assert.throws(() => action('migrate'))
      const result = action('migrate', { confirmed: true })
      assert.ok(result.records.some((r) => r.excerpt === '11번째 주문 차단'))
      assert.equal(readFileSync(ignore, 'utf8'), 'local.*\n')
      const files = git('ls-files', '--others', '--exclude-standard')
      assert.match(files, /\.intentframe\/records\//)
      assert.doesNotMatch(files, /\.intentframe\/qa\//)
      assert.equal(history(root, 'routes').length, 3)
    },
  )
