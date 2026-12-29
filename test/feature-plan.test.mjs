import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { candidateStates } from '../src/feature-plan.mjs'

describe('candidateStates', () => {
  const reqs = [
    { id: 'REQ-1', text: 'first', expected: 'ok' },
    { id: 'REQ-2', text: 'second', expected: 'ok' },
    { id: 'REQ-3', text: 'third', expected: 'ok' },
  ]

  it('returns only items matching requirements with valid label and url', () => {
    const items = [
      {
        id: 'REQ-1',
        url: ' /page?foo=1 ',
        label: ' 첫 번째 ',
        seed: { a: 1 },
        focus: '검색',
        draft: '예시',
      },
      { id: 'REQ-2', url: '/page?bar=2', label: '두 번째', focus: '입력' },
      {
        id: 'REQ-3',
        url: '/page',
        label: '세 번째',
        seed: undefined,
        focus: '입력',
        draft: '값',
      },
      { id: 'REQ-4', url: '/page', label: '존재 안 함' },
    ]
    const out = candidateStates(items, reqs)
    assert.equal(out.length, 3)
    assert.equal(out[0].id, 'REQ-1')
    assert.equal(out[0].url, '/page?foo=1')
    assert.equal(out[0].label, '첫 번째')
    assert.deepEqual(out[0].seed, { a: 1 })
    assert.equal(out[1].id, 'REQ-2')
    assert.equal(out[1].seed, undefined)
    assert.equal(out[2].id, 'REQ-3')
  })

  it('ignores non-object items and null', () => {
    const items = [
      null,
      'string',
      123,
      { id: 'REQ-1', url: '/x', label: 'ok' },
      undefined,
    ]
    const out = candidateStates(items, reqs)
    assert.equal(out.length, 1)
    assert.equal(out[0].label, 'ok')
  })

  it('excludes items with empty or whitespace-only label/url', () => {
    const items = [
      { id: 'REQ-1', url: '  ', label: 'ok' },
      { id: 'REQ-2', url: '/ok', label: '  ' },
      { id: 'REQ-3', url: '/ok', label: 'valid' },
    ]
    const out = candidateStates(items, reqs)
    assert.equal(out.length, 1)
    assert.equal(out[0].label, 'valid')
  })

  it('excludes all duplicate requirement ids in requirements array', () => {
    const dupReqs = [
      { id: 'REQ-1', text: 'a', expected: 'ok' },
      { id: 'REQ-1', text: 'b', expected: 'ok' },
      { id: 'REQ-2', text: 'c', expected: 'ok' },
    ]
    const items = [
      { id: 'REQ-1', url: '/1', label: 'one' },
      { id: 'REQ-2', url: '/2', label: 'two' },
    ]
    const out = candidateStates(items, dupReqs)
    assert.equal(out.length, 1)
    assert.equal(out[0].id, 'REQ-2')
  })

  it('excludes items with duplicate ids across items', () => {
    const items = [
      { id: 'REQ-1', url: '/a', label: 'a' },
      { id: 'REQ-1', url: '/b', label: 'b' },
      { id: 'REQ-2', url: '/c', label: 'c' },
    ]
    const out = candidateStates(items, reqs)
    assert.equal(out.length, 1)
    assert.equal(out[0].id, 'REQ-2')
  })

  it('returns [] for non-array inputs', () => {
    assert.deepEqual(candidateStates(null, reqs), [])
    assert.deepEqual(candidateStates('x', reqs), [])
    assert.deepEqual(
      candidateStates({ id: 'REQ-1', url: '/', label: 'x' }, reqs),
      [],
    )
  })

  it('caps at 100 items', () => {
    const manyReqs = Array.from({ length: 150 }, (_, i) => ({
      id: `REQ-${i}`,
      text: `t${i}`,
      expected: 'ok',
    }))
    const manyItems = Array.from({ length: 150 }, (_, i) => ({
      id: `REQ-${i}`,
      url: `/${i}`,
      label: `l${i}`,
    }))
    const out = candidateStates(manyItems, manyReqs)
    assert.equal(out.length, 100)
  })
})
