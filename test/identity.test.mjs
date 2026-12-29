import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../src/identity.mjs'
const req = (id, text, source = 'page') => ({
  id,
  text,
  source,
  origin: 'user',
})
test('reorder and edit preserve identity and only changed text increments version', () => {
  const before = [req('A', 'save'), req('B', 'open')]
  const next = reconcile(before, [req('C', 'close'), req('D', 'save')])
  assert.deepEqual(next, [
    { ...req('B', 'close'), version: 2 },
    { ...before[0], version: 1 },
  ])
  assert.deepEqual(reconcile(next, next), next)
  assert.deepEqual(reconcile(next, [req('B', 'close')]), [next[0]])
  assert.equal(reconcile(before, [req('C', 'close')])[0].id, 'C')
  assert.equal(reconcile(before, [req('E', 'save', 'plan')])[0].id, 'E')
  assert.equal(
    reconcile(next, [req('B', 'open'), req('C', 'close'), req('A', 'save')])[0]
      .id,
    'B-2',
  )
})

test('regression: fully changed pair does not inherit previous ids when text swapped', () => {
  const before = [req('A', '주문 저장'), req('B', '주문 취소')]
  const incoming = [req('C', '주문 취소하기'), req('D', '주문 저장하기')]
  const result = reconcile(before, incoming)
  // Both texts fully changed - no exact match, no stable ID match
  // Should NOT pair by position (ambiguous 2+ swap)
  // Both should get new IDs (or keep their incoming IDs)
  assert.equal(result[0].id, 'C')
  assert.equal(result[1].id, 'D')
  assert.equal(result[0].version, 1)
  assert.equal(result[1].version, 1)
})

test('single edit preserves id and increments version', () => {
  const before = [req('A', '주문 저장')]
  const incoming = [req('C', '주문 저장하기')]
  const result = reconcile(before, incoming)
  assert.equal(result[0].id, 'A')
  assert.equal(result[0].version, 2)
})

test('reorder preserves id', () => {
  const before = [req('A', '주문 저장'), req('B', '주문 취소')]
  const incoming = [req('C', '주문 취소'), req('D', '주문 저장')]
  const result = reconcile(before, incoming)
  assert.equal(result[0].id, 'B')
  assert.equal(result[1].id, 'A')
})

test('duplicate text in previous does not auto-match', () => {
  const before = [req('A', '저장'), req('B', '저장')]
  const incoming = [req('A', '저장'), req('B', '저장')]
  const result = reconcile(before, incoming)
  // Duplicate text in previous = ambiguous, no text match
  // Incoming IDs A, B are same as previous but still ambiguous
  // Both should get new IDs (A-2, B-2 since A and B are reserved)
  assert.equal(result[0].id, 'A-2')
  assert.equal(result[1].id, 'B-2')
  assert.equal(result[0].version, 1)
  assert.equal(result[1].version, 1)
})
