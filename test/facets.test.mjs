import test from 'node:test'
import assert from 'node:assert/strict'
import { filterTree, normalizeLabels } from '../src/facets.mjs'
const rows = [
  {
    key: 1,
    state: 'pass',
    labels: ['개발'],
    statement: 'cart',
    children: [
      {
        key: 2,
        expected: 'Pizza',
        children: [
          { key: 3, labels: ['디자인'] },
          { key: 4, labels: ['기획'] },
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
  assert.equal(list[0].state, 'pass')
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
