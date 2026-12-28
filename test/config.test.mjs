import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readDocument, patch } from '../src/config.mjs'

describe('config', () => {
  describe('readDocument', () => {
    it('returns settings and errors for basic intent.md', () => {
      const text = 'agent = TestProject\nmodel = gpt-4\nbudget = $10\n'
      const result = readDocument(text, 'intent.md')

      assert.equal(result.settings.agent, 'TestProject')
      assert.equal(result.settings.model, 'gpt-4')
      assert.equal(result.settings.budget, 10)
      assert.equal(result.errors.length, 0)
    })

    it('detects typo in setting name', () => {
      const text = 'agent = Test\nmoddel = gpt-4\n'
      const result = readDocument(text, 'intent.md')

      assert.equal(result.settings.agent, 'Test')
      assert.equal(result.settings.model, 'default')
      assert.ok(result.errors.some((e) => e.includes('unknown setting')))
    })

    it('detects duplicate setting', () => {
      const text = 'agent = First\nagent = Second\n'
      const result = readDocument(text, 'intent.md')

      assert.equal(result.settings.agent, 'First')
      assert.ok(result.errors.some((e) => e.includes('duplicate setting')))
    })

    it('detects malformed money value', () => {
      const text = 'budget = $abc\n'
      const result = readDocument(text, 'intent.md')

      assert.ok(result.errors.some((e) => e.includes('invalid value')))
    })

    it('detects page cannot loosen externalNetwork from deny to allow', () => {
      const projectSettings = {
        agent: 'codex',
        externalNetwork: 'deny',
        budget: 100,
        model: 'default',
      }
      const text = 'externalNetwork = allow\n'
      const result = readDocument(text, 'routes/login/page.md', projectSettings)

      assert.ok(result.errors.some((e) => e.includes('cannot loosen')))
    })

    it('detects budget exceeds project budget', () => {
      const projectSettings = { agent: 'codex', budget: 10, model: 'default' }
      const text = 'budget = $20\n'
      const result = readDocument(text, 'routes/login/page.md', projectSettings)

      assert.ok(result.errors.some((e) => e.includes('exceeds project limit')))
    })

    it('returns settings with inherited agent and model budget overrides', () => {
      const projectSettings = { agent: 'codex', model: 'default', budget: 50 }
      const text = 'model = small\nbudget = $5\n'
      const result = readDocument(text, 'routes/login/page.md', projectSettings)

      assert.equal(result.settings.agent, 'codex')
      assert.equal(result.settings.model, 'small')
      assert.equal(result.settings.budget, 5)
    })

    it('populates fields.requirements array from prose', () => {
      const text =
        'agent = Login\n\n이 페이지는 사용자 로그인을 처리합니다.\n\n- 이메일 입력 필수\n- 비밀번호 최소 8자'
      const result = readDocument(text, 'routes/login/page.md')

      assert.ok(Array.isArray(result.fields.requirements))
      assert.ok(result.fields.requirements.length >= 2)
    })

    it('parses new settings correctly', () => {
      const text = `
mode = manual
reviewer = off
requirementsMode = manual
functionalTest = false
monkeyCount = 100
maxRepairAttempts = 5
`
      const result = readDocument(text, 'intent.md')
      assert.equal(result.settings.mode, 'manual')
      assert.equal(result.settings.reviewer, 'off')
      assert.equal(result.settings.requirementsMode, 'manual')
      assert.equal(result.settings.functionalTest, false)
      assert.equal(result.settings.monkeyCount, 100)
      assert.equal(result.settings.maxRepairAttempts, 5)
    })

    it('detects readDocument page override with third argument defaults', () => {
      const text = 'mode = manual'
      const base = { budget: 100, externalNetwork: 'deny' }
      const result = readDocument(text, 'page.md', base)
      assert.equal(result.settings.mode, 'manual')
      assert.equal(result.settings.projectBudget, 100)
    })

    it('detects invalid values for new settings', () => {
      const text = 'mode = invalid\nmonkeyCount = 600\nmaxRepairAttempts = 10\n'
      const result = readDocument(text, 'intent.md')
      assert.ok(result.errors.some((e) => e.includes('invalid value')))
    })
  })

  describe('patch', () => {
    it('preserves CRLF line endings when patching', () => {
      const text = 'hello\r\nagent = codex\r\n'
      const result = patch(text, 'agent', 'claude')

      assert.ok(result.includes('\r\n'))
      assert.equal(result, 'hello\r\nagent = claude\r\n')
    })

    it('preserves prose when patching', () => {
      const text = 'hello\r\nworld\r\nagent = codex\r\n'
      const result = patch(text, 'agent', 'claude')

      assert.ok(result.includes('hello'))
      assert.ok(result.includes('world'))
      assert.ok(result.includes('agent = claude'))
    })

    it('appends new setting when key not found', () => {
      const text = 'model = Test\n'
      const result = patch(text, 'agent', 'claude')

      assert.ok(result.includes('model = Test'))
      assert.ok(result.includes('agent = claude'))
    })

    it('updates existing setting', () => {
      const text = 'agent = Old\ncodex = codex\n'
      const result = patch(text, 'agent', 'claude')

      assert.ok(result.includes('agent = claude'))
      assert.ok(!result.includes('agent = Old'))
    })
  })
})
