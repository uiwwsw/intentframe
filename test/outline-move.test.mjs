import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moveBranch } from '../src/outline-view.mjs'
const node = (...children) => ({ children })
test('reorder, nest and promote drafts without losing IDs or descendants', () => {
  const a = node(),
    b = { ...node(node()), key: 'keep' },
    c = node(),
    roots = [a, b, c]
  assert.ok(moveBranch(roots, b, c, 'after'))
  assert.deepEqual(roots, [a, c, b])
  assert.ok(moveBranch(roots, b, a, 'before'))
  assert.equal(roots[0], b)
  assert.ok(moveBranch(roots, b, c, 'inside'))
  assert.equal(c.children[0].key, 'keep')
  assert.ok(moveBranch(roots, b, c, 'after'))
  assert.equal(roots[2].children.length, 1)
})
test('depth, cycles and foreign objects are rejected before modifying the tree', () => {
  const child = node(),
    branch = node(child),
    target = node(),
    roots = [branch, node(node(node(target)))]
  const before = structuredClone(roots)
  for (const position of ['inside', 'after', 'before']) {
    assert.ok(!moveBranch(roots, branch, child, position))
    assert.ok(!moveBranch(roots, branch, node(), position))
  }
  assert.ok(!moveBranch(roots, branch, target, 'inside'))
  assert.deepEqual(roots, before)
  assert.ok(moveBranch(roots, child, target, 'inside'))
})
