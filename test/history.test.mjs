import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from '../src/guard.mjs'
import { archive, event, history, evidence, brief } from '../src/history.mjs'

test('archive saves bytes and returns digest', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const data = Buffer.from('test content')
  const digest = archive(dir, 'route1', data)

  assert.equal(typeof digest, 'string')
  assert.equal(digest.length, 64) // SHA-256 hex digest length
  const filePath = join(dir, '.intentframe/qa/history', hash('route1'), digest)
  assert.equal(readFileSync(filePath, 'utf8'), 'test content')
})

test('snapshot archive survives changed original text plan', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const originalContent = 'original plan content'
  const digest = archive(dir, 'route1', Buffer.from(originalContent))

  // 원본 내용을 변경해도 아카이브는 유지되어야 함
  writeFileSync(join(dir, 'plan.md'), 'modified plan content')

  // 아카이브된 내용은 여전히 읽을 수 있어야 함
  const recovered = evidence(dir, 'route1', digest)
  assert.equal(recovered.toString(), originalContent)
})

test('invalid digest traversal fails', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  // 형식과 맞지 않는 다이GEST는 즉시 실패
  assert.throws(
    () => evidence(dir, 'route1', 'invalid-digest'),
    /잘못된 기록입니다/,
  )
  assert.throws(
    () =>
      evidence(
        dir,
        'route1',
        'gggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg',
      ),
    /잘못된 기록입니다/,
  )
  // 64개의 '0'로 된 digest는 유효 형식이지만 존재하지 않음 → ENOENT 발생
  assert.throws(() => evidence(dir, 'route1', '0'.repeat(64)), {
    code: 'ENOENT',
  })
})

test('tampering blob fails', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const originalContent = 'original content'
  const digest = archive(dir, 'route1', Buffer.from(originalContent))

  // 아카이브 파일 자체를 변경하면 무결성 검증에 실패해야 함
  const filePath = join(dir, '.intentframe/qa/history', hash('route1'), digest)
  writeFileSync(filePath, 'tampered content')

  assert.throws(
    () => evidence(dir, 'route1', digest),
    /기록 파일이 변경되었습니다/,
  )
})

test('changed plan', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  // 파일 사전 생성
  writeFileSync(join(dir, 'intent.md'), 'intent content')
  mkdirSync(join(dir, 'resources'), { recursive: true })
  writeFileSync(join(dir, 'resources', 'plan.md'), 'original plan')
  writeFileSync(join(dir, 'page.md'), 'page content')

  const result = brief(
    dir,
    { file: 'intent.md', resources: [] },
    {
      id: 'route1',
      file: 'page.md',
      resources: [{ key: 'plan', file: 'resources/plan.md' }],
    },
  )
  // 아카이브된 원본 digest 검증
  const originalDigest = hash(readFileSync(join(dir, 'resources', 'plan.md')))
  assert.equal(result.plans[0].digest, originalDigest)
})

test('receipt history separated by route and persists', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  // route1에 이벤트 추가
  const event1 = event(dir, 'route1', { type: 'check', status: 'pass' })
  const event2 = event(dir, 'route1', { type: 'check', status: 'fail' })

  // route2에 이벤트 추가
  const event3 = event(dir, 'route2', { type: 'check', status: 'pass' })

  // history는 route별로 분리되어 조회됨
  const history1 = history(dir, 'route1')
  assert.equal(history1.length, 2)
  assert.equal(history1[0].id, 'route1')
  assert.equal(history1[0].type, 'check')
  assert.equal(history1[1].type, 'check')

  const history2 = history(dir, 'route2')
  assert.equal(history2.length, 1)
  assert.equal(history2[0].id, 'route2')

  // 다른 route의 이벤트는 포함되지 않음
  const allIds = new Set(history1.map((e) => e.id))
  assert.ok(history2.every((e) => !allIds.has(e.id) || e.id === 'route2'))
})
