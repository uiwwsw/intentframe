import { test } from 'node:test'
import assert from 'node:assert'
import { requestFor } from '../src/agent.mjs'

test('requestFor should handle settings and budget correctly', () => {
  // Scenario 1: Basic setup (codex)
  const node1 = {
    id: 'routes/login',
    settings: { agent: 'codex', model: 'alpha', reasoning: 'high' },
  }
  const res1 = requestFor(node1, [])
  assert.ok(res1.args.includes('--effort') && res1.args.includes('high'))
  assert.ok(res1.args.includes('--model') && res1.args.includes('alpha'))
  assert.deepStrictEqual(res1.issues, [])

  // Scenario 2: Tokens cap blocks
  const node2 = {
    id: 'routes/login',
    settings: { agent: 'codex', tokens: 100 },
  }
  const res2 = requestFor(node2, [])
  assert.ok(
    res2.issues.includes('This CLI cannot guarantee a hard token limit'),
  )

  // Scenario 3: External Network deny
  const node3 = {
    id: 'routes/login',
    settings: { agent: 'codex', externalNetwork: 'deny' },
  }
  const res3 = requestFor(node3, [])
  assert.ok(res3.issues.includes('Network denied'))

  // Scenario 4: Claude projectBudget 5 budget 4
  const now = new Date()
  const node4 = {
    id: 'routes/login',
    settings: {
      agent: 'claude',
      reasoning: 'medium',
      projectBudget: 5,
      budget: 4,
    },
  }
  const history = [{ id: 'routes/login', cost: 2, at: now.toISOString() }]
  const res4 = requestFor(node4, history, now)
  assert.strictEqual(res4.remaining, 2)
  assert.ok(res4.args.includes('--max-budget-usd') && res4.args.includes('2'))

  // Scenario 5: Exhausted budget
  const node5 = {
    id: 'routes/login',
    settings: {
      agent: 'claude',
      reasoning: 'medium',
      projectBudget: 5,
      budget: 2,
    },
  }
  const res5 = requestFor(node5, history, now)
  assert.ok(res5.issues.includes('Budget exhausted'))
})
