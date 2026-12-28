import { parse } from '../src/spec.mjs'
import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'

describe('parse', () => {
  it('한국어 기본 정보 - 경로: / - 타이틀: 홈', () => {
    const text = `## 기본 정보
- 경로: /
- 타이틀: 홈`
    const result = parse(text)
    assert.deepEqual(result.path, ['/'])
    assert.deepEqual(result.title, ['홈'])
  })

  it('## 기능 -> requirements', () => {
    const text = `## 기능
- 요구사항 A
- 요구사항 B`
    const result = parse(text)
    assert.deepEqual(result.requirements, ['요구사항 A', '요구사항 B'])
  })

  it('## Design preserving multiline plain lines', () => {
    const text = `## Design
- Design doc
  with multiple
  lines`
    const result = parse(text)
    assert.deepEqual(result.design, ['Design doc', 'with multiple', 'lines'])
  })

  it('bullet URLs preserved', () => {
    const text = `## References
- https://example.com
- https://test.org/path?query=1`
    const result = parse(text)
    assert.deepEqual(result.references, [
      'https://example.com',
      'https://test.org/path?query=1',
    ])
  })

  it('## Features alias requirements', () => {
    const text = `## Features
- Feature A
- Feature B`
    const result = parse(text)
    assert.deepEqual(result.requirements, ['Feature A', 'Feature B'])
  })

  it('## Dependencies and ## 완료 조건', () => {
    const text = `## Dependencies
- dep1
- dep2
## 완료 조건
- accept1
- accept2`
    const result = parse(text)
    assert.deepEqual(result.dependencies, ['dep1', 'dep2'])
    assert.deepEqual(result.acceptance, ['accept1', 'accept2'])
  })

  it('repeated headings preserve all content', () => {
    const text = `## 기능
- 첫 번째 요구사항
## 기능
- 두 번째 요구사항`
    const result = parse(text)
    assert.deepEqual(result.requirements, [
      '첫 번째 요구사항',
      '두 번째 요구사항',
    ])
  })
})
