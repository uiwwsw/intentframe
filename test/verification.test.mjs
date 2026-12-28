import { describe, it } from 'node:test'
import assert from 'node:assert'
import { assess } from '../src/reviewer.mjs'
import { validSteps } from '../src/test-runner.mjs'
import { explicitSteps } from '../src/test-generator.mjs'
import { repairDecision } from '../src/verdict.mjs'

describe('Verification API', () => {
  describe('reviewer.mjs: assess', () => {
    it('should not mark failed tests as pass', async () => {
      const plan = {
        items: [{ id: '1', origin: 'manual' }],
        tests: [{ id: '1' }],
      }
      const records = [
        {
          lifecycle: {
            tests: [
              { id: '1', status: 'fail', title: 'Test', reason: 'Error' },
            ],
          },
        },
      ]
      const settings = { mode: 'auto', reviewer: 'auto' }
      const ask = async () => [
        { id: '1', status: 'pass', reason: 'AI says pass' },
      ] // Mock ask

      const results = await assess(plan, records, settings, ask)
      assert.strictEqual(results[0].status, 'fail')
      assert.strictEqual(results[0].reason.includes('Error'), true)
    })

    it('should not mark unknown requirements as pass', async () => {
      const plan = {
        items: [{ id: '1', origin: 'manual' }],
        tests: [{ id: '2' }],
      } // Mismatch ID
      const records = [{ lifecycle: { tests: [{ id: '2', status: 'pass' }] } }]
      const settings = { mode: 'auto', reviewer: 'auto' }
      const ask = async () => [
        { id: '1', status: 'pass', reason: 'AI says pass' },
      ]

      const results = await assess(plan, records, settings, ask)
      assert.strictEqual(results[0].status, 'unknown')
    })
  })

  describe('test-runner.mjs: validSteps', () => {
    it('should validate correct steps', () => {
      assert.strictEqual(
        validSteps([
          ['click', 'Button'],
          ['show', 'Text'],
        ]),
        true,
      )
    })

    it('should invalidate incorrect steps', () => {
      assert.strictEqual(validSteps([['invalid', 'Arg']]), false)
    })
  })

  describe('test-generator.mjs: explicitSteps', () => {
    it('should parse arrow scenario', () => {
      const steps = explicitSteps('Button → Text')
      assert.deepStrictEqual(steps, [
        ['click', 'Button'],
        ['appears', 'Text'],
      ])
    })

    it('should parse prose scenario', () => {
      const steps = explicitSteps(
        '“Button” 버튼을 누르면 “Text”이(가) 나타난다.',
      )
      assert.deepStrictEqual(steps, [
        ['click', 'Button'],
        ['appears', 'Text'],
      ])
    })

    it('should return null for invalid syntax', () => {
      assert.strictEqual(explicitSteps('Invalid'), null)
    })
  })

  describe('verdict.mjs: repairDecision', () => {
    it('should stop retry if blocked', () => {
      const items = [{ id: '1', status: 'blocked' }]
      const settings = { mode: 'auto', autoRepair: true }
      const decision = repairDecision(items, settings, 0, [])
      assert.strictEqual(decision.retry, false)
      assert.strictEqual(
        decision.reason,
        '실행 환경을 확인한 뒤 다시 검증하세요.',
      )
    })

    it('should stop retry if no improvement', () => {
      const settings = {
        mode: 'auto',
        autoRepair: true,
        stopOnNoImprovement: true,
      }
      const previous = [{ id: '1', status: 'fail' }]
      const items = [{ id: '1', status: 'fail', repairable: true }]
      const decision = repairDecision(items, settings, 1, previous)
      assert.strictEqual(decision.retry, false)
      assert.strictEqual(decision.reason, '개선 사항 없음 또는 회귀 발생')
    })

    it('should stop retry on regression', () => {
      const settings = {
        mode: 'auto',
        autoRepair: true,
        stopOnNoImprovement: true,
      }
      const previous = [{ id: '1', status: 'pass' }]
      const items = [{ id: '1', status: 'fail', repairable: true }]
      const decision = repairDecision(items, settings, 1, previous)
      assert.strictEqual(decision.retry, false)
      assert.strictEqual(decision.reason, '개선 사항 없음 또는 회귀 발생')
    })
  })
})
