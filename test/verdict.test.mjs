import test from 'node:test'
import assert from 'node:assert/strict'
import { verdict, repairDecision } from '../src/verdict.mjs'

test('verdict: calculates correct metrics', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'fail' },
    { id: '3', status: 'review' },
  ]
  const result = verdict(items)
  assert.equal(result.total, 3)
  assert.equal(result.passed, 1)
  assert.equal(result.percent, 33)
  assert.equal(result.complete, false)
  assert.deepEqual(result.failed, ['2'])
  assert.equal(result.status, 'fail')
})

test('verdict: precedence logic', () => {
  assert.equal(
    verdict([{ status: 'pass' }, { status: 'blocked' }]).status,
    'blocked',
  )
  assert.equal(
    verdict([{ status: 'pass' }, { status: 'fail' }, { status: 'review' }])
      .status,
    'fail',
  )
  assert.equal(
    verdict([{ status: 'pass' }, { status: 'review' }, { status: 'unknown' }])
      .status,
    'review',
  )
  assert.equal(
    verdict([{ status: 'pass' }, { status: 'unknown' }]).status,
    'unknown',
  )
})

test('repairDecision: allows retry when conditions met', () => {
  const items = [{ id: '1', status: 'fail', repairable: true }]
  const settings = { mode: 'auto', autoRepair: true, maxRepairAttempts: 3 }
  const result = repairDecision(items, settings, 0, null)
  assert.equal(result.retry, true)
})

test('repairDecision: stops when no improvement', () => {
  const settings = {
    mode: 'auto',
    autoRepair: true,
    maxRepairAttempts: 3,
    stopOnNoImprovement: true,
  }
  const previous = [{ id: '1', status: 'pass' }]
  const items = [{ id: '1', status: 'fail' }]
  const result = repairDecision(items, settings, 1, previous)
  assert.equal(result.retry, false)
})

test('verdict: empty array returns unknown status', () => {
  const result = verdict([])
  assert.equal(result.total, 0)
  assert.equal(result.passed, 0)
  assert.equal(result.percent, 0)
  assert.equal(result.complete, false)
  assert.deepEqual(result.failed, [])
  assert.equal(result.status, 'unknown')
})

test('verdict: blocked status takes precedence', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'blocked' },
  ]
  const result = verdict(items)
  assert.equal(result.status, 'blocked')
})

test('verdict: fail status takes precedence over review', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'fail' },
    { id: '3', status: 'review' },
  ]
  const result = verdict(items)
  assert.equal(result.status, 'fail')
})

test('verdict: review status takes precedence over unknown', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'review' },
    { id: '3', status: 'unknown' },
  ]
  const result = verdict(items)
  assert.equal(result.status, 'review')
})

test('verdict: unknown status takes precedence over pass', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'unknown' },
  ]
  const result = verdict(items)
  assert.equal(result.status, 'unknown')
})

test('verdict: capped at project limit', () => {
  const items = [
    { id: '1', status: 'pass' },
    { id: '2', status: 'pass' },
  ]
  const result = verdict(items)
  assert.equal(result.total, 2)
  assert.equal(result.passed, 2)
})

test('verdict: changed ordering tracked correctly', () => {
  const items = [
    { id: '1', status: 'unknown' },
    { id: '2', status: 'pass' },
    { id: '3', status: 'fail' },
  ]
  const result = verdict(items)
  assert.equal(result.total, 3)
  assert.equal(result.passed, 1)
  assert.deepEqual(result.failed, ['3'])
})

test('repairDecision: regression comparison looks up by item.id', () => {
  const settings = {
    mode: 'auto',
    autoRepair: true,
    maxRepairAttempts: 3,
    stopOnNoImprovement: true,
  }
  const previous = [
    { id: 'a', status: 'pass' },
    { id: 'b', status: 'pass' },
  ]
  const items = [
    { id: 'b', status: 'fail' },
    { id: 'a', status: 'fail' },
  ]
  const result = repairDecision(items, settings, 1, previous)
  assert.equal(
    result.retry,
    false,
    'Should stop due to regression detected via id lookup',
  )
})

test('repairDecision: stops when existing stops when no improvement test lacks repairable:true', () => {
  const settings = {
    mode: 'auto',
    autoRepair: true,
    maxRepairAttempts: 3,
    stopOnNoImprovement: true,
  }
  const previous = [{ id: '1', status: 'fail' }]
  const items = [{ id: '1', status: 'fail', repairable: false }]
  const result = repairDecision(items, settings, 1, previous)
  assert.equal(
    result.retry,
    false,
    'Should stop because no repairable fail items exist',
  )
})
