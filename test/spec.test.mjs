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

  it('intentframe:request block adds lines to requirements', () => {
    const text = `## Requirements
<!-- intentframe:request -->
사용자 프로필 페이지를 구현해야 합니다.
- 프로필 사진 업로드 기능
- 이메일 주소 검증
<!-- /intentframe:request -->`
    const result = parse(text)
    assert.deepEqual(result.requirements, [
      '사용자 프로필 페이지를 구현해야 합니다.',
      '- 프로필 사진 업로드 기능',
      '- 이메일 주소 검증',
    ])
  })

  it('intentframe:request with Korean prose and markdown', () => {
    const text = `## Requirements
<!-- intentframe:request -->
먼저 사용자의 기존 대시보드 레이아웃을 확인해야 합니다.
그 다음, 다음 요청 사항을 구현하십시오:
- 실시간 채팅
- 파일 공유
<!-- /intentframe:request -->`
    const result = parse(text)
    assert.deepEqual(result.requirements, [
      '먼저 사용자의 기존 대시보드 레이아웃을 확인해야 합니다.',
      '그 다음, 다음 요청 사항을 구현하십시오:',
      '- 실시간 채팅',
      '- 파일 공유',
    ])
  })

  it('intentframe:request with empty block', () => {
    const text = `## Requirements
<!-- intentframe:request -->
<!-- /intentframe:request -->`
    const result = parse(text)
    assert.equal(result.requirements, undefined)
  })

  it('intentframe:request skips blank lines in prose', () => {
    const text = `## Requirements
<!-- intentframe:request -->
첫 번째 문단 내용입니다.

두 번째 문단 내용입니다.
<!-- /intentframe:request -->`
    const result = parse(text)
    assert.deepEqual(result.requirements, [
      '첫 번째 문단 내용입니다.',
      '두 번째 문단 내용입니다.',
    ])
  })

  it('intentframe:request in other section uses section key', () => {
    const text = `## 기능
- 요구사항 A

## 기본 정보
<!-- intentframe:request -->
요구사항 문서
<!-- /intentframe:request -->

## Design
- 디자인 요구사항`
    const result = parse(text)
    assert.deepEqual(result.requirements, ['요구사항 A'])
    assert.deepEqual(result.design, ['디자인 요구사항'])
    assert.deepEqual(result.path, undefined)
    assert.deepEqual(result.title, undefined)
  })
})
