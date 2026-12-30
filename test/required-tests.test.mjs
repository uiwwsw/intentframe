import test from 'node:test'
import assert from 'node:assert/strict'
import { gateItem } from '../src/qa-tree.mjs'

const item = {
  id: 'a',
  status: 'pass',
  implementation: 'implemented',
  approved: true,
  eligible: true,
}
const run = {
  item: 'a',
  status: 'pass',
  steps: [['disabled', '보내기']],
  result: { by: 'browser' },
}
test('only the selected item is gated, passing cannot override its base', () => {
  assert.deepEqual(gateItem(item, []), item)
  assert.deepEqual(gateItem(item, [{ ...run, item: 'b' }]), item)
  assert.equal(gateItem({ ...item, status: 'fail' }, [run]).status, 'fail')
  assert.equal(gateItem({ ...item, approved: false }, [run]).approved, false)
  assert.equal(gateItem(item, [run]).requiredTests.met, true)
})
for (const status of ['pending', 'manual', 'stale', 'blocked', 'fail']) {
  test('required test prevents approval: ' + status, () => {
    const result = gateItem(item, [run, { ...run, status, result: undefined }])
    assert.equal(result.requiredTests.passed, 1)
    assert.equal(result.requiredTests.total, 2)
    assert.equal(result.requiredTests.met, false)
    assert.notEqual(result.status, 'pass')
    assert.notEqual(result.implementation, 'implemented')
    assert.equal(result.eligible, false)
    assert.equal(result.approved, false)
  })
}
test('manual verdict only accepted for manual cases', () => {
  const manual = { ...run, result: { by: 'user' } }
  assert.equal(gateItem(item, [manual]).requiredTests.met, false)
  assert.equal(
    gateItem(item, [{ ...manual, steps: [] }]).requiredTests.met,
    true,
  )
})
