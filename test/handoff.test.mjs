import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handoff, restore } from '../src/handoff.mjs'
import { history } from '../src/history.mjs'

describe('handoff', () => {
  let dir

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'handoff-test-'))
  })

  after(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('handles handoff and restore', () => {
    const page = {
      id: 'test-page',
      qa: { key: 'qa-key' },
      verification: {
        items: [
          {
            id: 'item1',
            text: 'requirement 1',
            status: 'fail',
            reason: 'wrong',
          },
          { id: 'item2', text: 'requirement 2', status: 'pass' },
          { id: 'item3', text: 'requirement 3', status: 'pending' },
        ],
      },
    }

    // 1. Hand off
    const output = JSON.stringify(handoff(dir, page))

    // 2. Restore
    const restoreResult = restore(dir, page, output)
    assert.strictEqual(
      restoreResult,
      '인계 기록을 추가했습니다. 현재 버전에서 다시 검증하세요.',
    )

    // 3. Verify history
    const records = history(dir, page.id)
    const transfer = records.find((r) => r.type === 'transfer')
    assert.ok(transfer)
    assert.strictEqual(transfer.pending.length, 2)
  })

  it('rejects duplicate transfer (same import dedup)', () => {
    const page = {
      id: 'dup-page',
      qa: { key: 'qa-key' },
      verification: { items: [] },
    }
    const output = JSON.stringify(handoff(dir, page))
    restore(dir, page, output)

    // Second restore
    const result = restore(dir, page, output)
    assert.strictEqual(result, '이미 가져온 기록입니다.')
  })

  it('rejects cross page handoff', () => {
    const pageA = {
      id: 'page-a',
      qa: { key: 'qa-key' },
      verification: { items: [] },
    }
    const pageB = {
      id: 'page-b',
      qa: { key: 'qa-key' },
      verification: { items: [] },
    }

    const outputA = JSON.stringify(handoff(dir, pageA))

    assert.throws(
      () => {
        restore(dir, pageB, outputA)
      },
      { message: '인계할 페이지를 확인하세요.' },
    )
  })
})
