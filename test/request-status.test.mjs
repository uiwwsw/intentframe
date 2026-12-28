import { test } from 'node:test'
import assert from 'node:assert'
import { requestStatus } from '../src/request-status.mjs'

test('requestStatus logic', async (t) => {
  await t.test('보관 중', () => {
    const r = { key: '1', execute: false }
    const status = requestStatus(r, [])
    assert.strictEqual(status.pending, true)
    assert.strictEqual(status.label, '보관 중')
  })

  await t.test('실행 요청으로 연결됨', () => {
    const r = { key: '1', execute: false }
    const records = [{ key: '2', execute: true, originRequest: '1' }]
    const status = requestStatus(r, records)
    assert.strictEqual(status.pending, false)
    assert.strictEqual(status.label, '실행 요청으로 연결됨')
  })

  await t.test('실행 실패', () => {
    const r = { key: '1', execute: true }
    const records = [{ request: '1', type: 'failure' }]
    const status = requestStatus(r, records)
    assert.strictEqual(status.label, '실행 실패')
  })

  await t.test('수정 필요', () => {
    const r = { key: '1', execute: true }
    const records = [{ request: '1', type: 'result', failures: ['error'] }]
    const status = requestStatus(r, records)
    assert.strictEqual(status.label, '수정 필요')
  })

  await t.test('검증 완료', () => {
    const r = { key: '1', execute: true }
    const records = [
      { request: '1', type: 'result' },
      { request: '1', type: 'verification', summary: { complete: true } },
    ]
    const status = requestStatus(r, records)
    assert.strictEqual(status.label, '검증 완료')
  })

  await t.test('검토 필요', () => {
    const r = { key: '1', execute: true }
    const records = [{ request: '1', type: 'result' }]
    const status = requestStatus(r, records)
    assert.strictEqual(status.label, '검토 필요')
  })

  await t.test('결과 대기', () => {
    const r = { key: '1', execute: true }
    const status = requestStatus(r, [])
    assert.strictEqual(status.label, '결과 대기')
  })
})
