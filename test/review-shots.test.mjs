import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewShots } from '../src/review-shots.mjs'
import { assess } from '../src/reviewer.mjs'

const tested = { id: 'r', image: 'after', status: 'pass' }
const records = [
  {
    variant: 'mobile',
    actual: 'initial',
    lifecycle: { tests: [tested, tested, { id: 'other', image: 'other' }] },
  },
  { variant: 'wide', actual: 'initial', lifecycle: { tests: [tested] } },
  { actual: 'legacy' },
]
const items = [{ id: 'r' }]
test('검수할 요구사항에 해당하는 기능 캡처를 기본 화면보다 먼저 전달한다', () => {
  const shots = reviewShots(records, items)
  assert.deepEqual(shots, [
    { variant: 'mobile', digest: 'after', item: 'r' },
    { variant: 'wide', digest: 'after', item: 'r' },
    { variant: 'mobile', digest: 'initial' },
    { variant: 'wide', digest: 'initial' },
    { variant: '', digest: 'legacy' },
  ])
  for (const limit of [0, 1, 3])
    assert.deepEqual(reviewShots(records, items, limit), shots.slice(0, limit))
  assert.equal(
    reviewShots(
      [
        null,
        { actual: 42 },
        { lifecycle: { tests: [null, { id: 'r', image: 2 }] } },
      ],
      items,
    ).length,
    0,
  )
  assert.equal(
    reviewShots(
      Array.from({ length: 12 }, (_, i) => ({ actual: String(i) })),
      items,
    ).length,
    8,
  )
})
test('AI 검수가 실패를 지우지 않으며 시각 검사 해제 시 캡처가 전송되지 않는다', async () => {
  const plan = { items, tests: [{ id: 'r' }] }
  for (const visualTest of ['auto', 'off']) {
    const [result] = await assess(
      plan,
      [
        {
          actual: 'page',
          lifecycle: { tests: [{ ...tested, status: 'fail' }] },
        },
      ],
      { mode: 'auto', agent: 'codex', reviewer: 'auto', visualTest },
      async (request) => {
        assert.deepEqual(
          request.screens.map((s) => s.digest),
          visualTest === 'auto' ? ['after', 'page'] : [],
        )
        return [{ id: 'r', status: 'pass', reason: 'test review' }]
      },
    )
    assert.equal(result.status, 'fail')
    assert.equal(result.review, 'test review')
    assert.equal(result.reviewImages.length, visualTest === 'auto' ? 1 : 0)
  }
})
