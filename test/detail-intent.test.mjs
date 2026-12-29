import test from 'node:test'
import assert from 'node:assert/strict'
import { interpretDetail } from '../src/detail-intent.mjs'

const message = '테스트 메시지'

test('rename: 유효한 title 반환', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: ' 새 이름  ' }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.equal(result.kind, 'rename')
  assert.equal(result.title, '새 이름')
})

test('rename: title 150자 초과 시 fallback', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: 'a'.repeat(151) }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('rename: title 공백만 있으면 fallback', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: '   ' }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('rename: title에 줄바꿈 있으면 fallback', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: '이름\n줄바꿈' }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('detail: 유효한 children 반환', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [
        { statement: '버튼 클릭', expected: '모달 표시' },
        { statement: '폼 제출', expected: '데이터 저장' },
      ],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'detail')
  assert.equal(result.children.length, 2)
  assert.equal(result.children[0].statement, '버튼 클릭')
  assert.equal(result.children[0].expected, '모달 표시')
})

test('detail: children 8개 초과 시 최대 8개만 반환', () => {
  const children = Array.from({ length: 12 }, (_, i) => ({
    statement: `상태 ${i + 1}`,
    expected: `결과 ${i + 1}`,
  }))
  const rows = [{ id: 'item-detail', kind: 'detail', children }]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'detail')
  assert.equal(result.children.length, 8)
})

test('detail: 중복 children 제거', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [
        { statement: '버튼 클릭', expected: '모달 표시' },
        { statement: '버튼 클릭', expected: '모달 표시' },
        { statement: '폼 제출', expected: '데이터 저장' },
      ],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'detail')
  assert.equal(result.children.length, 2)
})

test('detail: statement이 비어있으면 건너뜀', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [
        { statement: '', expected: '결과' },
        { statement: '유효', expected: '결과' },
      ],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.children.length, 1)
  assert.equal(result.children[0].statement, '유효')
})

test('detail: expected가 비어있으면 건너뜀', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [
        { statement: '상태', expected: '' },
        { statement: '상태', expected: '결과' },
      ],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.children.length, 1)
})

test('detail: children이 배열이 아니면 fallback', () => {
  const rows = [{ id: 'item-detail', kind: 'detail', children: 'not-array' }]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('detail: statement에 줄바꿈 있으면 건너뜀', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [{ statement: '줄바꿈\n있음', expected: '결과' }],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('test: qaCriteria 호출하여 criteria 반환', () => {
  const rows = [
    { id: 'item-test', kind: 'test' },
    {
      type: 'qa-case',
      key: 'test-case-1',
      item: 'item-test',
      steps: [['click', 'Button']],
      title: '테스트 케이스',
      message: ' 테스트 케이스  ',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const result = interpretDetail(rows, 'item-test', message)
  assert.equal(result.kind, 'test')
  assert.ok(Array.isArray(result.criteria))
})

test('test: QA data 없으면 fallback=true 포함', () => {
  const rows = [{ id: 'item-test', kind: 'test' }]
  const result = interpretDetail(rows, 'item-test', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('중복 id 일치 시 fallback', () => {
  const rows = [
    { id: 'dup-id', kind: 'rename', title: '첫 번째' },
    { id: 'dup-id', kind: 'rename', title: '두 번째' },
  ]
  const result = interpretDetail(rows, 'dup-id', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('아이템 없으면 fallback', () => {
  const rows = [{ type: 'other', data: [] }]
  const result = interpretDetail(rows, 'missing-id', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('id 일치하는 아이템 없으면 fallback', () => {
  const rows = [{ id: 'other-id', kind: 'rename', title: '별도 이름' }]
  const result = interpretDetail(rows, 'missing-id', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('kind가 없으면 fallback', () => {
  const rows = [{ id: 'item-no-kind', title: '이름' }]
  const result = interpretDetail(rows, 'item-no-kind', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('유효하지 않은 kind이면 fallback', () => {
  const rows = [{ id: 'item-invalid', kind: 'unknown', title: '이름' }]
  const result = interpretDetail(rows, 'item-invalid', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('rows가 배열이 아니면 fallback', () => {
  const result = interpretDetail(null, 'item-id', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('message가 문자열이 아니면 fallback', () => {
  const rows = [{ id: 'item', kind: 'rename', title: '이름' }]
  const result = interpretDetail(rows, 'item', null)
  assert.equal(result.kind, 'test')
  assert.ok(result.criteria)
})

test('rename: title 문자열이 아니면 fallback', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: 123 }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('detail: children 항목의 statement/expected 타입이 문자열이 아니면 건너뜀', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [
        { statement: 123, expected: '결과' },
        { statement: '상태', expected: 456 },
      ],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('detail: 빈 children 배열이면 fallback', () => {
  const rows = [{ id: 'item-detail', kind: 'detail', children: [] }]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.equal(result.kind, 'test')
  assert.equal(result.fallback, true)
})

test('rename: 정상적인 rename 시 {kind, title}만 반환', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: '변경된 이름' }]
  const result = interpretDetail(rows, 'item-rename', message)
  assert.ok(!('criteria' in result))
  assert.ok(!('fallback' in result))
  assert.equal(result.kind, 'rename')
  assert.equal(result.title, '변경된 이름')
})

test('detail: 정상적인 detail 시 {kind, children}만 반환', () => {
  const rows = [
    {
      id: 'item-detail',
      kind: 'detail',
      children: [{ statement: '조건', expected: '결과' }],
    },
  ]
  const result = interpretDetail(rows, 'item-detail', message)
  assert.ok(!('criteria' in result))
  assert.ok(!('fallback' in result))
  assert.equal(result.kind, 'detail')
  assert.equal(result.children.length, 1)
})

test('test: 정상적인 test 시 {kind, criteria} 반환', () => {
  const rows = [
    { id: 'item-test', kind: 'test' },
    {
      type: 'qa-case',
      key: 'test-case',
      item: 'item-test',
      steps: [],
      title: '테스트',
      message: ' 테스트 ',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const result = interpretDetail(rows, 'item-test', message)
  assert.ok(!('children' in result))
  assert.ok(!('title' in result))
  assert.equal(result.kind, 'test')
  assert.ok(Array.isArray(result.criteria))
})
