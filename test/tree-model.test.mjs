import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requirementTree } from '../src/tree-model.mjs'

test('requirementTree nested structure', () => {
  const file = '/page.md'
  const page = {
    file,
    outline: {
      title: 'Page',
      items: [
        {
          key: 'k1',
          statement: 'Root',
          expected: 'E1',
          children: [
            {
              key: 'k2',
              statement: 'Child',
              expected: 'E2',
              children: [],
            },
          ],
        },
      ],
    },
    verification: {
      items: [
        { id: 'v1', source: file + '#k1', status: 'pass', text: 'Root' },
        { id: 'v2', source: file + '#k2', status: 'fail', text: 'Child' },
        { id: 'v3', source: 'other', status: 'pass', text: 'Orphan' },
      ],
    },
  }

  const tree = requirementTree(page)

  // Root + Orphan = 2 roots
  assert.equal(tree.length, 2)

  // Verify structure
  const root = tree[0]
  assert.equal(root.item.id, 'v1')
  assert.equal(root.children.length, 1)
  assert.equal(root.children[0].item.id, 'v2')

  // Verify state aggregation: fail in child makes parent review/fail
  assert.equal(root.state, 'fail')
  assert.equal(root.passed, 1)
  assert.equal(root.total, 2)
})

test('raw, nested detail, stale and unlinked checks are counted exactly once without an outline', () => {
  const rows = [
    { id: 'a', status: 'pass' },
    { id: 'b', status: 'unknown', parent: 'a' },
    { id: 'c', status: 'pass', stale: true },
    { id: 'd', status: 'blocked' },
    { id: 'e', status: 'unknown', parent: 'deleted' },
  ]
  const tree = requirementTree({ verification: { items: rows } })
  assert.deepEqual(
    tree.map((x) => [x.item.id, x.passed, x.total, x.state]),
    [
      ['a', 1, 2, 'review'],
      ['c', 0, 1, 'review'],
      ['d', 0, 1, 'review'],
      ['e', 0, 1, 'unknown'],
    ],
  )
})
