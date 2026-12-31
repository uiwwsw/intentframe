import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { reviewSummary } from '../src/review-types.mjs'

describe('reviewSummary', () => {
  it('기본 기능: checks 집계 및 중복 key 처리', () => {
    const checks = [
      { key: 'a', status: 'pass' },
      { key: 'a', status: 'fail' }, // 같은 key, fail 우선
      { key: 'b', status: 'pass' },
    ]
    const result = reviewSummary(checks)
    assert.deepEqual(result['기능'], { total: 2, passed: 1, status: 'fail' })
  })

  it('kinds 처리: 기능+기획 동시 포함', () => {
    const checks = [{ key: 'a', status: 'pass', kinds: ['기능', '기획'] }]
    const result = reviewSummary(checks)
    assert.deepEqual(result['기능'], { total: 1, passed: 1, status: 'pass' })
    assert.deepEqual(result['기획'], { total: 1, passed: 1, status: 'pass' })
  })

  it('opinions 처리: 최신순(앞의 것)만 유효', () => {
    const opinions = [
      { kind: '기능', status: 'pass' }, // 최신 (인덱스 0)
      { kind: '기능', status: 'changes' }, // 이전
    ]
    const result = reviewSummary([], opinions)
    assert.deepEqual(result['기능'], { total: 1, passed: 1, status: 'pass' })
  })

  it('design 처리', () => {
    const design = { status: 'manual' }
    const result = reviewSummary([], [], design)
    assert.deepEqual(result['디자인'], {
      total: 1,
      passed: 0,
      status: 'manual',
    })
  })

  it('상태 우선순위: fail은 pass를 덮음', () => {
    const checks = [{ key: '1', status: 'pass' }]
    const opinions = [{ kind: '기능', status: 'fail' }]
    const result = reviewSummary(checks, opinions)
    assert.equal(result['기능'].status, 'fail')
    assert.equal(result['기능'].total, 2)
    assert.equal(result['기능'].passed, 1)
  })

  it('상태 우선순위: changes > fail > stale > manual > pending > pass', () => {
    const checks = [
      { key: '1', status: 'pass' },
      { key: '2', status: 'pending' },
      { key: '3', status: 'manual' },
      { key: '4', status: 'stale' },
      { key: '5', status: 'fail' },
      { key: '6', status: 'changes' },
    ]
    const result = reviewSummary(checks)
    assert.equal(result['기능'].status, 'changes')
    assert.equal(result['기능'].total, 6)
  })

  it('빈 입력 처리', () => {
    const result = reviewSummary([])
    assert.equal(result['기능'].status, 'pending')
    assert.equal(result['기능'].total, 0)
    assert.equal(result['기획'].status, 'pending')
    assert.equal(result['디자인'].status, 'pending')
  })

  it('실패를 덮지 못하는 직접 승인 테스트 (우선순위 확인)', () => {
    const checks = [{ key: 'a', status: 'fail' }]
    const opinions = [{ kind: '기능', status: 'pass' }] // 직접 승인 성격
    const result = reviewSummary(checks, opinions)
    // fail(1) 이 pass(5) 보다 우선순위가 높으므로 status는 fail이어야 함
    assert.equal(result['기능'].status, 'fail')
    assert.equal(result['기능'].total, 2)
    assert.equal(result['기능'].passed, 1)
  })
})
