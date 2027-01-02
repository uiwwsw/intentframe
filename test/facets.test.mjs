import test from 'node:test'
import assert from 'node:assert/strict'
import { filterTree, normalizeLabels } from '../src/facets.mjs'
const rows = [
  {
    key: 1,
    status: 'pass',
    labels: ['개발'],
    statement: 'cart',
    children: [
      {
        key: 2,
        status: 'pass',
        expected: 'Pizza',
        children: [
          { key: 3, status: 'fail', labels: ['디자인'] },
          { key: 4, status: 'fail', expected: 'Delivery', labels: ['기획'] },
        ],
      },
    ],
  },
]
test('normalize multiple labels', () => {
  assert.deepEqual(
    normalizeLabels(['디자인', '개발', '개발', 'unknown', '기획']),
    ['기획', '디자인', '개발'],
  )
  assert.deepEqual(normalizeLabels(null), [])
})
test('keep ancestors when filtering', () => {
  const list = filterTree(rows, { label: '기획' })
  assert.equal(list[0].status, 'pass')
  assert.equal(list[0].children[0].children[0].key, 4)
})
test('combined case insensitive search and unlabelled filter', () => {
  assert.equal(
    filterTree(rows, { label: '미분류', query: 'pizza' })[0].children[0].key,
    2,
  )
  assert.deepEqual(filterTree(rows, { label: '기획', query: 'pizza' }), [])
})
test('nested sort never changes the persisted order', () => {
  const list = filterTree(rows, { sort: true })
  assert.equal(list[0].children[0].children[0].key, 4)
  assert.equal(rows[0].children[0].children[0].key, 3)
})
test('combine status, label and query without counting context rows', () => {
  const matches = []
  const result = filterTree(rows, {
    status: 'fail',
    query: 'delivery',
    label: '기획',
    onMatch: (row) => matches.push(row.key),
  })
  assert.deepEqual(matches, [4])
  assert.equal(result[0].status, 'pass')
  assert.deepEqual(result[0].children[0].children.map((i) => i.key), [4])
})
test('count each matching sibling and return no rows for conflicting filters', () => {
  let count = 0
  filterTree(rows, { status: 'fail', onMatch: () => count++ })
  assert.equal(count, 2)
  assert.deepEqual(filterTree(rows, { status: 'pass', label: '기획' }), [])
})
