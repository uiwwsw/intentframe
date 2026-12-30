import test from 'node:test'
import assert from 'node:assert/strict'
import { modeDetail } from '../src/detail-intent.mjs'

const message = '테스트 메시지'

test('verify: 실행 단계를 그대로 보존한다', () => {
  const criteria = [
    {
      title: '전송',
      steps: [
        ['click', '보내기'],
        ['appears', '완료'],
      ],
    },
  ]
  assert.deepEqual(
    modeDetail([{ id: 'a', criteria }], 'a', message, 'verify'),
    { kind: 'test', criteria },
  )
})
test('verify: rename 응답도 test kind로만 반환', () => {
  const rows = [
    { id: 'item-rename', kind: 'rename', title: '변경 이름' },
    {
      type: 'qa-case',
      key: 'case-1',
      item: 'item-rename',
      steps: [['click', '버튼']],
      title: '테스트',
      message: '테스트',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const result = modeDetail(rows, 'item-rename', message, 'verify')
  assert.equal(result.kind, 'test')
  assert.ok(Array.isArray(result.criteria))
})

test('implement: 유효한 rename 반환', () => {
  const rows = [{ id: 'item-rename', kind: 'rename', title: ' 새 이름  ' }]
  const result = modeDetail(rows, 'item-rename', message, 'implement')
  assert.equal(result.kind, 'rename')
  assert.equal(result.title, '새 이름')
})

test('implement: 유효한 parent 반환', () => {
  const rows = [
    {
      id: 'item-parent',
      kind: 'parent',
      title: ' 부모 제목 ',
      expected: ' 부모 기대값 ',
    },
  ]
  const result = modeDetail(rows, 'item-parent', message, 'implement')
  assert.equal(result.kind, 'parent')
  assert.equal(result.title, '부모 제목')
  assert.equal(result.expected, '부모 기대값')
})

test('implement: 유효한 update 반환', () => {
  const rows = [
    {
      id: 'item-update',
      kind: 'update',
      title: ' 업데이트 제목 ',
      expected: ' 업데이트 기대값 ',
    },
  ]
  const result = modeDetail(rows, 'item-update', message, 'implement')
  assert.equal(result.kind, 'update')
  assert.equal(result.title, '업데이트 제목')
  assert.equal(result.expected, '업데이트 기대값')
})

test('implement: 유효한 detail 반환', () => {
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
  const result = modeDetail(rows, 'item-detail', message, 'implement')
  assert.equal(result.kind, 'detail')
  assert.equal(result.children.length, 2)
  assert.equal(result.children[0].statement, '버튼 클릭')
  assert.equal(result.children[0].expected, '모달 표시')
})

test('implement: parent title 검증 (1-150자, 단일 줄)', () => {
  const rows = [
    {
      id: 'item-parent',
      kind: 'parent',
      title: 'a'.repeat(151),
      expected: '기대값',
    },
  ]
  const result = modeDetail(rows, 'item-parent', message, 'implement')
  assert.equal(result.kind, 'detail')
  assert.ok(result.children.length >= 1)
})

test('implement: parent expected 검증 (1-400자, 단일 줄)', () => {
  const rows = [
    {
      id: 'item-parent',
      kind: 'parent',
      title: '제목',
      expected: 'a'.repeat(401),
    },
  ]
  const result = modeDetail(rows, 'item-parent', message, 'implement')
  assert.equal(result.kind, 'detail')
  assert.ok(result.children.length >= 1)
})

test('implement: parent title에 줄바꿈 있으면 detail로 폴백', () => {
  const rows = [
    {
      id: 'item-parent',
      kind: 'parent',
      title: '제목\n줄바꿈',
      expected: '기대값',
    },
  ]
  const result = modeDetail(rows, 'item-parent', message, 'implement')
  assert.equal(result.kind, 'detail')
})

test('implement: update title 검증 실패 시 detail 폴백', () => {
  const rows = [
    { id: 'item-update', kind: 'update', title: '', expected: '기대값' },
  ]
  const result = modeDetail(rows, 'item-update', message, 'implement')
  assert.equal(result.kind, 'detail')
})

test('implement: test 응답은 트리 항목으로만 처리', () => {
  const rows = [
    { id: 'item-test', kind: 'test' },
    {
      type: 'qa-case',
      key: 'case-1',
      item: 'item-test',
      steps: [
        ['click', '보내기'],
        ['appears', '완료'],
      ],
      title: '유효한 스텝',
      message: '유효한 스텝',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const result = modeDetail(rows, 'item-test', message, 'implement')
  assert.equal(result.kind, 'detail')
  assert.ok(result.children.length >= 1)
})

test('implement: 일치하는 아이템 없으면 detail 폴백', () => {
  const rows = [{ id: 'other-id', kind: 'rename', title: '별도 이름' }]
  const result = modeDetail(rows, 'missing-id', message, 'implement')
  assert.equal(result.kind, 'detail')
  assert.ok(result.children.length >= 1)
})

test('implement: 중복 id 일치 시 detail 폴백', () => {
  const rows = [
    { id: 'dup-id', kind: 'rename', title: '첫 번째' },
    { id: 'dup-id', kind: 'rename', title: '두 번째' },
  ]
  const result = modeDetail(rows, 'dup-id', message, 'implement')
  assert.equal(result.kind, 'detail')
})

test('implement: kind 없는 아이템이면 detail 폴백', () => {
  const rows = [{ id: 'item-no-kind', title: '이름' }]
  const result = modeDetail(rows, 'item-no-kind', message, 'implement')
  assert.equal(result.kind, 'detail')
})

test('알 수 없는 모드는 에러 발생', () => {
  const rows = [{ id: 'item', kind: 'test' }]
  assert.throws(
    () => modeDetail(rows, 'item', message, 'unknown'),
    /Unknown mode: unknown/,
  )
})

test('알 수 없는 모드(빈 문자열)도 에러 발생', () => {
  const rows = [{ id: 'item', kind: 'test' }]
  assert.throws(() => modeDetail(rows, 'item', message, ''), /Unknown mode: /)
})
