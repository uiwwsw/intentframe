import test from 'node:test'
import assert from 'node:assert/strict'
import { diffVersions } from '../src/version-diff.mjs'

test('빈 배열은 빈 결과 반환', () => {
  const result = diffVersions([], [])
  assert.deepEqual(result, [])
})

test('하나의 노드 추가', () => {
  const before = []
  const after = [
    { id: 'a', text: '로그인', expected: '로그인 페이지 표시', children: [] },
  ]
  const result = diffVersions(before, after)

  assert.equal(result.length, 1)
  assert.equal(result[0].kind, 'add')
  assert.equal(result[0].id, 'a')
  assert.equal(result[0].before, null)
  assert.deepEqual(result[0].after.text, '로그인')
  assert.deepEqual(result[0].after.expected, '로그인 페이지 표시')
  assert.deepEqual(result[0].after.path, [])
  assert.equal(result[0].after.index, 0)
})

test('하나의 노드 삭제', () => {
  const before = [
    { id: 'a', text: '로그인', expected: '로그인 페이지 표시', children: [] },
  ]
  const after = []
  const result = diffVersions(before, after)

  assert.equal(result.length, 1)
  assert.equal(result[0].kind, 'remove')
  assert.equal(result[0].id, 'a')
  assert.deepEqual(result[0].before.text, '로그인')
  assert.equal(result[0].after, null)
})

test('텍스트 수정', () => {
  const before = [
    { id: 'a', text: '로그인', expected: '페이지 표시', children: [] },
  ]
  const after = [
    { id: 'a', text: '회원가입', expected: '페이지 표시', children: [] },
  ]
  const result = diffVersions(before, after)

  assert.equal(result.length, 1)
  assert.equal(result[0].kind, 'edit')
  assert.equal(result[0].id, 'a')
  assert.equal(result[0].before.text, '로그인')
  assert.equal(result[0].after.text, '회원가입')
})

test('예상 결과 수정', () => {
  const before = [
    { id: 'a', text: '로그인', expected: '페이지 표시', children: [] },
  ]
  const after = [
    {
      id: 'a',
      text: '로그인',
      expected: '로그인 성공 시 리디렉션',
      children: [],
    },
  ]
  const result = diffVersions(before, after)

  assert.equal(result.length, 1)
  assert.equal(result[0].kind, 'edit')
  assert.equal(result[0].before.expected, '페이지 표시')
  assert.equal(result[0].after.expected, '로그인 성공 시 리디렉션')
})

test('동일한 노드는 변경되지 않음', () => {
  const node = {
    id: 'a',
    text: '로그인',
    expected: '페이지 표시',
    children: [],
  }
  const before = [node]
  const after = [node]
  const result = diffVersions(before, after)

  assert.deepEqual(result, [])
})

test('부모 변경 시 move 감지', () => {
  const before = [
    {
      id: 'parent1',
      text: '부모1',
      expected: '',
      children: [{ id: 'child1', text: '자식1', expected: '', children: [] }],
    },
  ]
  const after = [
    { id: 'parent1', text: '부모1', expected: '', children: [] },
    {
      id: 'parent2',
      text: '부모2',
      expected: '',
      children: [{ id: 'child1', text: '자식1', expected: '', children: [] }],
    },
  ]
  const result = diffVersions(before, after)

  // child1이 부모가 변경됨 -> move
  assert.ok(result.some((r) => r.kind === 'move' && r.id === 'child1'))
})

test('형제 순서 변경은 move로 감지', () => {
  const before = [
    { id: 'a', text: 'A', expected: '', children: [] },
    { id: 'b', text: 'B', expected: '', children: [] },
    { id: 'c', text: 'C', expected: '', children: [] },
  ]
  const after = [
    { id: 'c', text: 'C', expected: '', children: [] },
    { id: 'b', text: 'B', expected: '', children: [] },
    { id: 'a', text: 'A', expected: '', children: [] },
  ]
  const result = diffVersions(before, after)

  // a와 c가 순서 변경 -> move
  const moves = result.filter((r) => r.kind === 'move')
  assert.equal(moves.length, 2)
})

test('중첩된 구조에서 move', () => {
  const before = [
    {
      id: 'p1',
      text: '부모1',
      expected: '',
      children: [
        { id: 'c1', text: '자식1', expected: '', children: [] },
        { id: 'c2', text: '자식2', expected: '', children: [] },
      ],
    },
  ]
  const after = [
    {
      id: 'p1',
      text: '부모1',
      expected: '',
      children: [
        { id: 'c2', text: '자식2', expected: '', children: [] },
        { id: 'c1', text: '자식1', expected: '', children: [] },
      ],
    },
  ]
  const result = diffVersions(before, after)

  const moves = result.filter((r) => r.kind === 'move')
  assert.equal(moves.length, 1)
  assert.deepEqual(moves[0].before.path, ['부모1'])
  assert.notEqual(moves[0].before.index, moves[0].after.index)
})

test('동일한 id의 노드가 부모 변경 + 텍스트 변경', () => {
  const before = [
    {
      id: 'p1',
      text: '부모1',
      expected: '',
      children: [{ id: 'c', text: '자식', expected: 'old', children: [] }],
    },
  ]
  const after = [
    { id: 'p1', text: '부모1', expected: '', children: [] },
    {
      id: 'p2',
      text: '부모2',
      expected: '',
      children: [{ id: 'c', text: '자식변경', expected: '', children: [] }],
    },
  ]
  const result = diffVersions(before, after)

  // c가 부모 변경 + 텍스트 변경
  // move와 edit이 모두 발생해야 함
  assert.ok(result.some((r) => r.kind === 'move' && r.id === 'c'))
  assert.ok(result.some((r) => r.kind === 'edit' && r.id === 'c'))
})

test('자식 노드의 조상 변경만으로는 자식이 moved로 표시되지 않음', () => {
  const before = [
    {
      id: 'grandparent',
      text: '상위',
      expected: '',
      children: [
        {
          id: 'parent',
          text: '부모',
          expected: '',
          children: [{ id: 'child', text: '자식', expected: '', children: [] }],
        },
      ],
    },
  ]
  const after = [
    {
      id: 'grandparent',
      text: '상위변경',
      expected: '',
      children: [
        {
          id: 'parent',
          text: '부모',
          expected: '',
          children: [{ id: 'child', text: '자식', expected: '', children: [] }],
        },
      ],
    },
  ]
  const result = diffVersions(before, after)

  // grandparent만 텍스트 변경 -> edit
  // child는 부모 변경 없음 -> 아무것도 없음
  assert.equal(result.length, 1)
  assert.equal(result[0].kind, 'edit')
})

test('상위 문구와 하위 완료 조건 변경, 추가와 삭제 구별', () => {
  // 특정 노드에 집중하여 검증
  const before = [
    {
      id: 'root',
      text: '루트',
      expected: '',
      children: [
        {
          id: 'section1',
          text: '섹션1',
          expected: '',
          children: [
            { id: 'item1', text: '아이템1', expected: '체크', children: [] },
            { id: 'item2', text: '아이템2', expected: '체크', children: [] },
          ],
        },
        { id: 'section2', text: '섹션2', expected: '', children: [] },
      ],
    },
  ]
  const after = [
    {
      id: 'root',
      text: '루트',
      expected: '',
      children: [
        {
          id: 'section1',
          text: '섹션1변경',
          expected: '',
          children: [
            { id: 'item1', text: '아이템1', expected: '변경됨', children: [] },
            { id: 'item2', text: '아이템2', expected: '체크', children: [] },
          ],
        },
        { id: 'section3', text: '섹션3', expected: '', children: [] },
      ],
    },
  ]
  const result = diffVersions(before, after)

  // section1: edit (text 변경)
  // item1: edit (expected 변경)
  // section3: add
  // section2: remove
  const edits = result.filter((r) => r.kind === 'edit')
  const adds = result.filter((r) => r.kind === 'add')
  const removes = result.filter((r) => r.kind === 'remove')

  assert.equal(edits.length, 2)
  assert.ok(edits.some((e) => e.id === 'section1'))
  assert.ok(edits.some((e) => e.id === 'item1'))
  assert.ok(adds.some((a) => a.id === 'section3'))
  assert.ok(removes.some((r) => r.id === 'section2'))
})

test('LCS 기반 reorder는 삽입/삭제/reparent를 무시', () => {
  // A, B, C가 있고 B가 삭제되고 D가 추가된 후 A, C, D 순서
  // LCS는 A, C를 유지하므로 D만 추가로 처리
  const before = [
    { id: 'a', text: 'A', expected: '', children: [] },
    { id: 'b', text: 'B', expected: '', children: [] },
    { id: 'c', text: 'C', expected: '', children: [] },
  ]
  const after = [
    { id: 'a', text: 'A', expected: '', children: [] },
    { id: 'c', text: 'C', expected: '', children: [] },
    { id: 'd', text: 'D', expected: '', children: [] },
  ]
  const result = diffVersions(before, after)

  const adds = result.filter((r) => r.kind === 'add')
  const removes = result.filter((r) => r.kind === 'remove')

  assert.equal(result.length, 2)
  assert.equal(adds.length, 1)
  assert.equal(adds[0].id, 'd')
  assert.equal(removes.length, 1)
  assert.equal(removes[0].id, 'b')
})
