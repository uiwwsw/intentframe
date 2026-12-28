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
