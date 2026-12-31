import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { track } from '../src/tracking.mjs'
import { event, history } from '../src/history.mjs'
import { addReviews } from '../src/feature-review.mjs'

test('a new design retains two witnessed functional passes, never a design verdict or a changed feature', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'intent-review-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const id = 'REQ-abcdef123456',
    def = {
      id,
      origin: 'outline',
      source: 'routes/page.md#cart',
      version: 1,
      text: '피자 10개 상한',
      expected: '11번째 주문 차단',
    }
  const step = { id, title: '11번째', steps: [['show', '상한']] }
  const input = { items: [def], key: 'spec' }
  function read(designDigest, context = 'same') {
    const page = {
      id: 'routes',
      file: 'routes/page.md',
      fields: { owns: [] },
      outline: { items: [{ key: 'cart', labels: ['기획'], children: [] }] },
      designs: ['cart.png'],
      qa: {
        key: designDigest,
        designDigest,
        context,
        checks: [{}, { pass: true }],
      },
    }
    track(root, page, input, null, 'fp', 'policy', false, {
      ...input,
      tests: [step],
    })
    addReviews(root, page, history(root, 'routes'))
    return page.verification.items[0]
  }
  const initial = read('old')
  const result = { ...step, status: 'pass' }
  const witness = () =>
    event(root, 'routes', {
      type: 'capture',
      variant: 'cart.png',
      lifecycle: { tests: [result] },
    }).key
  const first = witness(),
    last = witness()
  const summary = {
    version: 'old',
    designDigest: 'old',
    featureBases: { [id]: initial.basis },
    key: 'spec',
    fingerprint: 'fp',
    policy: 'policy',
    rounds: 2,
    items: [{ ...def, status: 'pass', results: [result] }],
  }
  event(root, 'routes', {
    type: 'verification',
    summary,
    firstRecords: [first],
    records: [last],
  })
  event(root, 'routes', {
    type: 'comparison',
    item: id,
    basis: initial.designBasis,
    linked: true,
    variant: 'cart.png',
    score: { exact: false },
  })
  const before = read('old')
  assert.equal(before.reviews['디자인'].status, 'fail')
  assert.equal(before.reviews['기획'].status, 'pass')
  assert.equal(before.reviewRequested, true)
  const after = read('new')
  assert.equal(after.reviews['디자인'].status, 'stale')
  assert.equal(after.reviews['기능'].status, 'pass')
  assert.equal(after.carried, true)
  assert.equal(after.approved, false)
  assert.equal(read('new', 'edited code').stale, true)
  event(root, 'routes', { type: 'verification', summary, records: [last] })
  assert.equal(read('new').stale, true)
})
