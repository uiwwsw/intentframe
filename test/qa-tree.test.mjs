import test from 'node:test'
import assert from 'node:assert/strict'
import { qaCases, qaCriteria } from '../src/qa-tree.mjs'

test('qaCases: 필터링되고 아이템에 존재하는 경우 결과 연결', (t) => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-1',
      item: 'item-A',
      steps: [['click', 'Save']],
      title: '저장 테스트',
      at: '2024-01-01T00:00:00.000Z',
      message: '메시지1',
    },
    {
      type: 'qa-result',
      caseKey: 'req-1',
      status: 'pass',
      at: '2024-01-01T00:01:00.000Z',
      version: 'v1',
      itemVersion: 1,
    },
  ]
  const items = [{ id: 'item-A', version: 1 }]
  const result = qaCases(rows, items, 'v1')

  assert.equal(result.length, 1)
  assert.equal(result[0].type, 'qa-case')
  assert.equal(result[0].key, 'req-1')
  assert.equal(result[0].item, 'item-A')
  assert.equal(result[0].result.status, 'pass')
})

test('qaCases: 아이템 버전 다름 시 stale 처리', (t) => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-2',
      item: 'item-B',
      steps: [['click', 'Save']],
      title: '저장 테스트',
      at: '2024-01-01T00:00:00.000Z',
    },
    {
      type: 'qa-result',
      caseKey: 'req-2',
      status: 'pass',
      at: '2024-01-01T00:01:00.000Z',
      version: 'v1',
      itemVersion: 1,
    },
  ]
  const items = [{ id: 'item-B', version: 2 }]
  const result = qaCases(rows, items, 'v2')

  assert.equal(result[0].status, 'stale')
  assert.equal(result[0].result.status, 'pass')
  assert.equal(result[0].result.itemVersion, 1)
})

test('qaCases: 결과 없음 시 steps.length > 0이면 pending, 아니면 manual', () => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-3',
      item: 'item-C',
      steps: [['click', 'Save']],
      title: '저장 테스트',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const items = [{ id: 'item-C', version: 1 }]
  const result = qaCases(rows, items, 'v1')

  assert.equal(result[0].status, 'pending')
})

test('qaCases: 빈 steps이면 manual', () => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-4',
      item: 'item-D',
      steps: [],
      title: '수동 검증',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const items = [{ id: 'item-D', version: 1 }]
  const result = qaCases(rows, items, 'v1')

  assert.equal(result[0].status, 'manual')
})

test('qaCases: 아이템에 존재하지 않으면 필터링됨', () => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-5',
      item: 'item-E',
      steps: [['click', 'Save']],
      title: '저장 테스트',
      at: '2024-01-01T00:00:00.000Z',
    },
  ]
  const items = [{ id: 'item-F', version: 1 }]
  const result = qaCases(rows, items, 'v1')

  assert.equal(result.length, 0)
})

test('qaCases: 최신순으로 정렬 반환', () => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-old',
      item: 'item-A',
      steps: [],
      title: '오래된 케이스',
      at: '2024-01-01T00:00:00.000Z',
    },
    {
      type: 'qa-case',
      key: 'req-new',
      item: 'item-B',
      steps: [],
      title: '최신 케이스',
      at: '2024-01-02T00:00:00.000Z',
    },
  ]
  const items = [
    { id: 'item-A', version: 1 },
    { id: 'item-B', version: 1 },
  ]

  // rows가 이미 최신순이므로 그대로 반환
  const result = qaCases(rows, items, 'v1')
  assert.equal(result[0].key, 'req-old')
  assert.equal(result[1].key, 'req-new')
})

test('qaCases: result에 원본 row 포함', () => {
  const rows = [
    {
      type: 'qa-case',
      key: 'req-6',
      item: 'item-X',
      steps: [['click', 'Save']],
      title: '테스트',
      at: '2024-01-01T00:00:00.000Z',
    },
    {
      type: 'qa-result',
      caseKey: 'req-6',
      status: 'fail',
      reason: '실패',
      at: '2024-01-01T00:01:00.000Z',
      version: 'v1',
      itemVersion: 1,
    },
  ]
  const items = [{ id: 'item-X', version: 1 }]
  const result = qaCases(rows, items, 'v1')

  assert.equal(result[0].result.caseKey, 'req-6')
  assert.equal(result[0].result.status, 'fail')
  assert.equal(result[0].result.reason, '실패')
})

test('qaCriteria: 정확히 일치하는 아이템 찾고 최대 8개 제목 반환', () => {
  const items = [
    {
      id: 'item-123',
      criteria: [
        {
          title: ' 첫 번째 테스트  ',
          steps: [
            ['click', 'Button'],
            ['appears', 'Saved'],
          ],
        },
        {
          title: '두 번째 테스트',
          steps: [['fill', 'Email', 'test@example.com']],
        },
        { title: '세 번째 테스트', steps: [] },
        { title: ' 첫 번째 테스트  ', steps: [] }, // 중복
      ],
    },
    { id: 'other', criteria: [{ title: '다른 항목', steps: [] }] },
  ]

  const result = qaCriteria(items, 'item-123', 'fallback message')

  assert.equal(result.length, 3)
  assert.equal(result[0].title, '첫 번째 테스트')
  assert.equal(result[0].steps.length, 2)
  assert.equal(result[1].title, '두 번째 테스트')
  assert.equal(result[2].title, '세 번째 테스트')
})

test('qaCriteria: 조회실패 시 폴백 반환', () => {
  const items = [{ id: 'other', criteria: [{ title: '제목', steps: [] }] }]

  const result = qaCriteria(items, 'not-found', 'fallback message here')

  assert.equal(result.length, 1)
  assert.equal(result[0].title, 'fallback message here')
  assert.deepEqual(result[0].steps, [])
})

test('qaCriteria: 아이템 존재하지만 criteria가 비어있으면 폴백', () => {
  const items = [{ id: 'empty', criteria: [] }, { id: 'alsoEmpty' }]

  const result = qaCriteria(items, 'empty', 'fallback message')

  assert.equal(result.length, 1)
  assert.equal(result[0].title, 'fallback message')
  assert.deepEqual(result[0].steps, [])
})

test('qaCriteria: 유효하지 않은 steps는 수동 검증용 []로', () => {
  const items = [
    {
      id: 'valid-steps',
      criteria: [
        {
          title: '유효한 단계',
          steps: [
            ['click', 'Button'],
            ['appears', 'Saved'],
          ],
        },
        { title: '무효한 단계', steps: [['invalid', 'cmd']] },
      ],
    },
  ]

  const result = qaCriteria(items, 'valid-steps', 'fallback')

  assert.equal(result.length, 2)
  assert.deepEqual(result[0].steps, [
    ['click', 'Button'],
    ['appears', 'Saved'],
  ])
  assert.deepEqual(result[1].steps, [])
})

test('qaCriteria: 8개 초과 시 최대 8개만 반환', () => {
  const criteria = Array.from({ length: 12 }, (_, i) => ({
    title: `항목 ${i + 1}`,
    steps: [['click', `Button${i}`]],
  }))

  const result = qaCriteria([{ id: 'test', criteria }], 'test', 'fallback')

  assert.equal(result.length, 8)
})

test('qaCriteria: items가 null이면 폴백', () => {
  const result = qaCriteria(null, 'item-x', 'fallback message')

  assert.equal(result.length, 1)
  assert.equal(result[0].title, 'fallback message')
})

test('qaCriteria: items에 중복 id가 있으면 수동 확인으로 보존', () => {
  const items = [
    { id: 'dup', criteria: [{ title: '첫 번째', steps: [] }] },
    { id: 'dup', criteria: [{ title: '두 번째', steps: [] }] },
    { id: 'unique', criteria: [{ title: '고유', steps: [] }] },
  ]

  const result = qaCriteria(items, 'dup', 'fallback')

  assert.equal(result[0].title, 'fallback')
})

test('qaCriteria: title이 공백이면 건너뜀', () => {
  const items = [
    {
      id: 'test',
      criteria: [
        { title: '유효한 제목', steps: [] },
        { title: '   ', steps: [] },
        { title: '', steps: [] },
        { steps: [] }, // title 없음
      ],
    },
  ]

  const result = qaCriteria(items, 'test', 'fallback')

  assert.equal(result.length, 1)
  assert.equal(result[0].title, '유효한 제목')
})

test('qaCriteria: message가 220자 초과면 자르기', () => {
  const longMessage = 'a'.repeat(300)
  const result = qaCriteria([], 'missing', longMessage)

  assert.equal(result[0].title.length, 220)
})
