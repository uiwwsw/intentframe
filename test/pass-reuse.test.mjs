import assert from 'node:assert/strict'
import test from 'node:test'
import { reusablePasses } from '../src/pass-reuse.mjs'

function fixture() {
  const records = ['phone', 'desktop'].map((variant) => ({
    key: variant + '-proof',
    variant,
    lifecycle: {
      tests: [
        { id: 'a', title: '첫째', status: 'fail' },
        { id: 'other', title: '둘째', status: 'pass' },
        { id: 'a', title: '둘째', caseKey: 'custom', status: 'pass' },
        {
          id: 'a',
          title: '둘째',
          status: 'pass',
          reason: 'ok',
          image: variant,
        },
      ],
    },
  }))
  return {
    id: 'a',
    title: '둘째',
    index: 1,
    count: 2,
    at: 'original',
    first: structuredClone(records),
    last: records,
  }
}
test('각 디자인의 통과 근거와 최초 시각 유지', () => {
  const x = fixture()
  Object.assign(x.last[0].lifecycle.tests[3], {
    at: 'earlier',
    reusedFrom: 'original-key',
  })
  assert.deepEqual(reusablePasses(x), [
    {
      status: 'pass',
      reason: 'ok',
      image: 'phone',
      at: 'earlier',
      reusedFrom: 'original-key',
    },
    {
      status: 'pass',
      reason: 'ok',
      image: 'desktop',
      at: 'original',
      reusedFrom: 'desktop-proof',
    },
  ])
})
test('한 회차라도 실패하거나 누락된 근거는 재사용하지 않는다', () => {
  for (const change of [
    (x) => (x.first[0].lifecycle.tests[3].status = 'fail'),
    (x) => (x.last[1].lifecycle.tests[3].status = 'blocked'),
    (x) => (x.first[1].variant = 'different'),
    (x) => x.last[1].lifecycle.tests.pop(),
    (x) => (x.last[0].error = 'timeout'),
    (x) => (x.first[0] = undefined),
    (x) => (x.last = []),
    (x) => (x.title = '다른 제목'),
  ]) {
    const x = fixture()
    change(x)
    assert.equal(reusablePasses(x), null)
  }
})
