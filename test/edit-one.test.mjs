import test from 'node:test'
import assert from 'node:assert/strict'
import { reviseBranch } from '../src/outline.mjs'

const tree = [
  {
    key: 'parent',
    statement: '메뉴',
    expected: '메뉴판 표시',
    children: [
      {
        key: 'child',
        statement: '담기',
        expected: '1개',
        children: [
          { key: 'deep', statement: '삭제', expected: '0개', children: [] },
        ],
      },
      { key: 'sibling', statement: '닫기', expected: '숨김', children: [] },
    ],
  },
]

test('edit one branch while retaining its identity, parent, descendants and siblings', () => {
  const before = structuredClone(tree)
  const edited = reviseBranch(tree, 'child', '한 판 담기', '한 판 표시')
  assert.deepEqual(tree, before)
  const expected = structuredClone(tree)
  Object.assign(expected[0].children[0], {
    statement: '한 판 담기',
    expected: '한 판 표시',
  })
  assert.deepEqual(edited, expected)
  assert.notEqual(edited[0].children[1], tree[0].children[1])
})

test('reject stale, ambiguous, blank and multiline edits', () => {
  assert.throws(() => reviseBranch(tree, 'missing', '조건', '기준'))
  assert.throws(() => reviseBranch([...tree, ...tree], 'child', '조건', '기준'))
  for (const [statement, expected] of [
    [' ', '기준'],
    ['조건', ' '],
    ['조건\n두 번째', '기준'],
  ]) {
    assert.throws(() => reviseBranch(tree, 'child', statement, expected))
  }
})
