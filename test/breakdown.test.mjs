import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  saveGroups,
  readGroups,
  proposedGroups,
  checklist,
  applyChoices,
  sourcesFor,
} from '../src/breakdown.mjs'
import { document } from '../src/spec.mjs'
const text = '## 요구사항\r\n로그인 화면\r\n'
const source = 'REQ-123456789abc'
const first = {
  statement: '로그인 버튼을 누른다',
  expected: '로그인 성공 표시',
}
const second = { statement: '로그인을 취소한다', expected: '취소 안내' }
const group = { source, title: '로그인', items: [first, second] }
const choices = [
  {
    ...group,
    items: [
      { ...first, selected: true },
      { ...second, selected: false },
    ],
  },
]
test('선택한 항목만 저장하고 원본과 줄바꿈을 유지한다', () => {
  const saved = saveGroups(text, choices)
  assert.ok(saved.startsWith(text))
  assert.ok(!saved.includes(second.statement))
  assert.deepEqual(document(saved).fields, document(text).fields)
  assert.deepEqual(readGroups(saved), [{ ...group, items: [first] }])
  assert.equal(saveGroups(saved, choices), saved)
  const removed = saveGroups(saved, [
    { ...group, items: [{ ...first, selected: false }] },
  ])
  assert.deepEqual(readGroups(removed), [])
})
test('잘못된 출처와 중복, 형식 오류는 새 제안에서 제외한다', () => {
  const sources = [{ id: source }]
  const items = [
    first,
    null,
    first,
    { ...second, expected: 'bad\nline' },
    second,
  ]
  assert.deepEqual(
    proposedGroups(
      [{ ...group, source: 'REQ-111111111111' }, { ...group, items }, group],
      sources,
    ),
    [group],
  )
  assert.throws(() => proposedGroups([group], []))
  assert.throws(() =>
    saveGroups(text, [
      {
        ...group,
        items: [{ ...first, selected: true, statement: 'bad\nline' }],
      },
    ]),
  )
  assert.throws(() => readGroups('```intentframe-checklist\ninvalid\n```'))
  const many = Array.from({ length: 80 }, (_, i) => ({
    ...first,
    statement: 'item ' + i,
  }))
  assert.equal(
    proposedGroups([{ ...group, items: many }], sources)[0].items.length,
    60,
  )
})
test('새 제안은 기존 채택 내용을 덮어쓰지 않으며 이전 제안으로는 저장할 수 없다', () => {
  const saved = saveGroups(text, choices)
  const page = {
    text: saved,
    proposal: { key: 'new' },
    checklist: checklist(saved, [group]),
  }
  assert.deepEqual(page.checklist, choices)
  assert.throws(() => applyChoices(page, 'old', choices))
  assert.throws(() =>
    applyChoices(page, 'new', [{ ...choices[0], source: 'other' }]),
  )
  assert.equal(applyChoices(page, 'new', choices), saved)
})
test('분석 가능한 자료만 원본으로 사용한다', () => {
  const raw = [
    { origin: 'user' },
    { origin: 'design', source: 'screen.jpg' },
    { origin: 'image', source: 'annotated.png' },
    { origin: 'design', source: 'https://example.com/a.png' },
    { origin: 'plan', manual: true },
    { origin: 'plan' },
    { origin: 'user', use: 'reference' },
    { origin: 'detail' },
  ]
  assert.deepEqual(
    sourcesFor(raw, 'codex').map((i) => i.origin),
    ['user', 'design', 'image', 'plan'],
  )
  assert.deepEqual(
    sourcesFor(raw, 'claude').map((i) => i.origin),
    ['user', 'design', 'image', 'plan'],
  )
})
