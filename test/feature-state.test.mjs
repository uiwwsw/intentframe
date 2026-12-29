import { strict as assert } from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localEntry, saveFeatures, featureFor } from '../src/feature-state.mjs'
import { history } from '../src/history.mjs'

const ROOT = mkdtempSync(join(tmpdir(), 'fs-test-'))
const NODE_ID = 'node-1'
const PATH = '/chat'
const NODE = {
  id: NODE_ID,
  fields: { path: [PATH], owns: ['REQ-1'] },
  featureSource: 'src-1',
}
const REQS = [{ id: 'REQ-1', text: 'req', expected: 'ok' }]

after(() => rmSync(ROOT, { recursive: true, force: true }))

describe('localEntry', () => {
  it('allows same page with query and hash', () => {
    assert.equal(localEntry('/chat?view=list', PATH), '/chat?view=list')
    assert.equal(localEntry('/chat#thread', PATH), '/chat#thread')
  })
  it('rejects https, protocol-relative, backslash, different page, token', () => {
    assert.equal(localEntry('https://x.com/chat', PATH), undefined)
    assert.equal(localEntry('//chat', PATH), undefined)
    assert.equal(localEntry('/chat\\x', PATH), undefined)
    assert.equal(localEntry('/other', PATH), undefined)
    assert.equal(localEntry('/chat?token=abc', PATH), undefined)
  })
})

describe('saveFeatures + featureFor', () => {
  it('writes history, reads back, invalidates on change, rejects sensitive, skips unmanaged seed', () => {
    const items = [
      {
        id: 'REQ-1',
        url: '/chat?q=1',
        label: '테스트',
        focus: '검색',
        seed: { a: 1 },
      },
    ]
    const n = saveFeatures(ROOT, NODE, 'src-1', REQS, items, true)
    assert.equal(n, 1)

    const hist = history(ROOT, NODE_ID)
    assert.equal(hist.length, 1)
    assert.equal(hist[0].type, 'feature-states')

    const state = featureFor(NODE, REQS[0], hist, true)
    assert.ok(state)
    assert.equal(state.url, '/chat?q=1')
    assert.deepEqual(state.seed, { a: 1 })

    // changed requirement invalidates
    assert.equal(
      featureFor(NODE, { ...REQS[0], text: 'changed' }, hist, true),
      undefined,
    )
    assert.equal(
      featureFor({ ...NODE, featureSource: 'src-2' }, REQS[0], hist, true),
      undefined,
    )

    // sensitive seed rejected
    const items3 = [
      { id: 'REQ-1', url: '/chat?q=1', label: '테스트', seed: { token: 'x' } },
    ]
    assert.equal(saveFeatures(ROOT, NODE, 'src-1', REQS, items3, true), 0)

    // unmanaged seed excluded
    const items4 = [
      { id: 'REQ-1', url: '/chat?q=1', label: '테스트', seed: { a: 1 } },
    ]
    saveFeatures(ROOT, NODE, 'src-1', REQS, items4, false)
    const hist4 = history(ROOT, NODE_ID)
    const state4 = featureFor(NODE, REQS[0], hist4, false)
    assert.ok(state4)
    assert.equal(state4.seed, undefined)
  })
})
