import { describe, it } from 'node:test'
import { decode } from '../src/cli-output.mjs'
import assert from 'node:assert/strict'

describe('decode', () => {
  describe('claude', () => {
    it('should decode claude response', () => {
      const result = JSON.stringify({
        result: 'Hello world',
        usage: { input_tokens: 10, output_tokens: 5 },
        total_cost_usd: 0.01,
        modelUsage: { 'claude-sonnet-4': {} },
      })
      const decoded = decode(result, 'claude')
      assert.equal(decoded.body, 'Hello world')
      assert.equal(decoded.metrics.input_tokens, 10)
      assert.equal(decoded.metrics.output_tokens, 5)
      assert.equal(decoded.cost, 0.01)
      assert.equal(decoded.model, 'claude-sonnet-4')
    })

    it('should throw on claude error', () => {
      const result = JSON.stringify({ is_error: true, error: 'Rate limited' })
      assert.throws(
        () => decode(result, 'claude'),
        /Provider returned an error/,
      )
    })
  })

  describe('codex', () => {
    it('should decode codex JSONL response with agent_message and turn.completed', () => {
      const result =
        '{"item":{"type":"agent_message","text":"Hello world"}}' +
        '\n' +
        '{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":5}}'
      const decoded = decode(result, 'codex')
      assert.equal(decoded.body, 'Hello world')
      assert.equal(decoded.metrics.input_tokens, 10)
      assert.equal(decoded.metrics.output_tokens, 5)
    })

    it('should handle codex response without turn.completed', () => {
      const result = '{"item":{"type":"agent_message","text":"Just message"}}'
      const decoded = decode(result, 'codex')
      assert.equal(decoded.body, 'Just message')
      assert.equal(decoded.metrics.input_tokens, undefined)
      assert.equal(decoded.metrics.output_tokens, undefined)
    })
  })

  describe('gemini', () => {
    it('should decode gemini json response with stats.models', () => {
      const result = JSON.stringify({
        response: 'Hello from gemini',
        stats: {
          models: {
            gem: {
              tokens: { prompt: 20, candidates: 10 },
            },
          },
        },
      })
      const decoded = decode(result, 'gemini')
      assert.equal(decoded.body, 'Hello from gemini')
      assert.equal(decoded.metrics.input_tokens, 20)
      assert.equal(decoded.metrics.output_tokens, 10)
      assert.equal(decoded.cost, undefined)
      assert.equal(decoded.model, 'gem')
    })

    it('should decode gemini response with multiple models', () => {
      const result = JSON.stringify({
        response: 'Multi model response',
        stats: {
          models: {
            gem: { tokens: { prompt: 10, candidates: 5 } },
            other: { tokens: { prompt: 5, candidates: 3 } },
          },
        },
      })
      const decoded = decode(result, 'gemini')
      assert.equal(decoded.body, 'Multi model response')
      assert.equal(decoded.metrics.input_tokens, 15)
      assert.equal(decoded.metrics.output_tokens, 8)
      assert.equal(decoded.model, null)
    })

    it('should handle empty response', () => {
      const result = JSON.stringify({ response: '' })
      const decoded = decode(result, 'gemini')
      assert.equal(decoded.body, '')
      assert.equal(decoded.metrics.input_tokens, undefined)
      assert.equal(decoded.metrics.output_tokens, undefined)
    })

    it('should return undefined metrics when no stats.models', () => {
      const result = JSON.stringify({ response: 'No stats' })
      const decoded = decode(result, 'gemini')
      assert.equal(decoded.body, 'No stats')
      assert.equal(decoded.metrics.input_tokens, undefined)
      assert.equal(decoded.metrics.output_tokens, undefined)
      assert.equal(decoded.model, null)
    })

    it('should throw on gemini error', () => {
      const result = JSON.stringify({ error: 'Rate limited' })
      assert.throws(
        () => decode(result, 'gemini'),
        /Provider returned an error/,
      )
    })
  })

  describe('opencode', () => {
    it('should decode opencode JSONL response', () => {
      const result =
        '{"type":"text","part":{"text":"Hello "}}\n{"type":"text","part":{"text":"world"}}\n{"type":"step_finish","part":{"cost":0,"tokens":{"input":10,"output":5}}}'
      const decoded = decode(result, 'opencode')
      assert.equal(decoded.body, 'Hello world')
      assert.equal(decoded.metrics.input_tokens, 10)
      assert.equal(decoded.metrics.output_tokens, 5)
      assert.equal(decoded.cost, 0)
    })

    it('should accumulate tokens and cost across multiple steps', () => {
      const result =
        '{"type":"text","part":{"text":"A"}}\n{"type":"step_finish","part":{"cost":0.001,"tokens":{"input":10,"output":5}}}\n{"type":"text","part":{"text":"B"}}\n{"type":"step_finish","part":{"cost":0.002,"tokens":{"input":20,"output":15}}}'
      const decoded = decode(result, 'opencode')
      assert.equal(decoded.body, 'AB')
      assert.equal(decoded.metrics.input_tokens, 30)
      assert.equal(decoded.metrics.output_tokens, 20)
      assert.equal(decoded.cost, 0.003)
    })

    it('should return undefined metrics when no step_finish', () => {
      const result =
        '{"type":"text","part":{"text":"Hello"}}\n{"type":"text","part":{"text":"world"}}'
      const decoded = decode(result, 'opencode')
      assert.equal(decoded.body, 'Helloworld')
      assert.equal(decoded.metrics.input_tokens, undefined)
      assert.equal(decoded.metrics.output_tokens, undefined)
      assert.equal(decoded.cost, undefined)
    })

    it('should throw on opencode error', () => {
      const result = '{"type":"error","message":"Something went wrong"}'
      assert.throws(
        () => decode(result, 'opencode'),
        /Provider returned an error/,
      )
    })
  })

  describe('custom', () => {
    it('should return raw result as body', () => {
      const result = '{"custom":"data"}'
      const decoded = decode(result, 'custom')
      assert.equal(decoded.body, '{"custom":"data"}')
    })
  })

  describe('unknown agent rejection', () => {
    it('should throw on unknown agent', () => {
      const result = '{"item":{"type":"agent_message","text":"Done"}}'
      assert.throws(
        () => decode(result, 'unknown'),
        /Invalid or malformed response/,
      )
    })
  })

  describe('error handling', () => {
    it('should throw on broken JSON', () => {
      assert.throws(
        () => decode('not json', 'unknown'),
        /Invalid or malformed response/,
      )
    })

    it('should throw on empty input', () => {
      assert.throws(
        () => decode('', 'unknown'),
        /Invalid or malformed response/,
      )
    })
  })
})
