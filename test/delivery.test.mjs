import { describe, it } from 'node:test'
import { strict as assert } from 'node:assert/strict'
import { deliveryAssets, inspectDelivery } from '../src/delivery.mjs'
import { setGoal } from '../src/config.mjs'

describe('delivery', () => {
  it('deliveryAssets empty for existing or web', () => {
    assert.deepEqual(
      deliveryAssets({ existing: true, settings: { output: 'pwa' } }),
      {},
    )
    assert.deepEqual(deliveryAssets({ settings: { output: 'web' } }), {})
  })
  it('deliveryAssets PWA', () => {
    const res = deliveryAssets({
      existing: false,
      settings: { output: 'pwa' },
      nodes: [{ fields: { heading: ['Test'] } }],
    })
    const manifest = JSON.parse(res['intentframe-pwa/app.webmanifest'])
    assert.equal(manifest.name, 'Test')
    assert.deepEqual(
      manifest.icons.map((i) => i.sizes),
      ['192x192', '512x512'],
    )
    for (const icon of manifest.icons)
      assert.equal(
        res[icon.src.slice(1)].readUInt32BE(16),
        parseInt(icon.sizes),
      )
  })
  it('inspectDelivery mobile-web', async () => {
    const page = { evaluate: async () => 'width=device-width' }
    const res = await inspectDelivery(page, 'mobile-web', { overflow: false })
    assert.equal(res.pass, true)
    assert.equal(
      (await inspectDelivery(page, 'mobile-web', { overflow: 1 })).pass,
      false,
    )
  })
  it('inspectDelivery ios/android/desktop', async () => {
    const page = {
      context: () => ({ newCDPSession: () => Promise.resolve({}) }),
    }
    for (const target of ['ios', 'android', 'desktop']) {
      const res = await inspectDelivery(page, target, {})
      assert.equal(res.pass, false)
      assert.equal(res.blocked, true)
    }
  })
  it('setGoal validation', () => {
    const res = setGoal('# Test\n', { output: 'pwa', purpose: '예약' })
    assert.match(res, /purpose = 예약/)
    assert.match(res, /output = pwa/)
    assert.doesNotMatch(setGoal(res, { output: 'web' }), /purpose/)
    assert.throws(() => setGoal(res, { purpose: '목적\nagent = other' }))
    assert.throws(() => setGoal('# Test\n', { output: 'wrong' }))
  })
})
