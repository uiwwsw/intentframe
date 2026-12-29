import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizePages,
  readOutline,
  withOutline,
  keysFor,
} from '../src/outline.mjs'
import { document } from '../src/spec.mjs'
const req = { statement: '예약', expected: '예약 목록 표시' }
const root = { path: '/', title: '첫', items: [req] }
const help = {
  path: '/help',
  title: '도움',
  items: [{ statement: '질문', expected: '답변 표시' }],
}
const check = (pages) => normalizePages(pages, '/', ['/', '/other'])
test('현재 화면과 새 페이지를 함께 정리하고 필드 제한', () => {
  const pages = check([{ ...root, untrusted: 'ignored' }, help])
  assert.deepEqual(
    pages.map((p) => p.path),
    ['/', '/help'],
  )
  assert.deepEqual(pages[0].items, [{ ...req, children: [] }])
  assert.equal(pages[0].untrusted, undefined)
})
test('중복, 기존 페이지, 예약 경로, 잘못된 필드와 무제한 재귀 차단', () => {
  for (const path of [
    '/other',
    '/help',
    '/../bad',
    '/_shared',
    '/a/resources',
    '/a//b',
    '/a.md',
    '/foo?x',
  ])
    assert.throws(() => check([root, help, { ...root, path }]))
  assert.throws(() => check([help]))
  for (const items of [
    [],
    [{ ...req, expected: 'x\ny' }],
    [req, req],
    Array.from({ length: 101 }, (_, i) => ({ ...req, statement: String(i) })),
  ])
    assert.throws(() => check([{ ...root, items }]))
  let node = req
  for (let i = 0; i < 5; i++) node = { ...req, children: [node] }
  assert.throws(() => check([{ ...root, items: [node] }]))
})
test('원본 보존, 설정 삽입 방지, 수정 시 ID 보존과 삭제', () => {
  const text = '한 줄 기획\r\n'
  const page = {
    ...normalizePages(
      [
        {
          ...root,
          items: [
            { ...req, children: [{ ...req, statement: 'framework = custom' }] },
          ],
        },
      ],
      '/',
      [],
      new Set(),
    )[0],
    plan: 'plan',
    sources: [],
  }
  const saved = withOutline(text, page)
  assert.deepEqual(readOutline(saved), page)
  assert.deepEqual(document(saved), document(text))
  const revised = readOutline(saved)
  revised.items[0].statement = '나의 예약'
  revised.items[0].children = []
  const [clean] = normalizePages([revised], '/', [], keysFor(page))
  const next = withOutline(saved, { ...revised, ...clean })
  assert.ok(next.startsWith(text) && !next.includes('framework'))
  assert.equal(readOutline(next).items[0].key, page.items[0].key)
  assert.throws(() => normalizePages([revised], '/', [], new Set()))
})

import { appendBranches } from '../src/outline-store.mjs'
test('new conditions attach to an existing branch without rewriting edited nodes', () => {
  const tree = [
    { ...req, key: 'root', children: [{ ...req, key: 'child', children: [] }] },
  ]
  const more = { statement: '결제', expected: '영수증', children: [] }
  const updated = appendBranches(tree, [more], [{ parentKey: 'child' }])
  assert.deepEqual(updated[0].children[0].children, [more])
  assert.equal(tree[0].children[0].children.length, 0)
  assert.equal(
    appendBranches(tree, [more], [{ parentKey: 'gone' }])[1].statement,
    '결제',
  )
  assert.throws(() => appendBranches(updated, [more], [{ parentKey: 'child' }]))
})
