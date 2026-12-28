import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { matchElement } from '../src/anchor.mjs'

describe('matchElement', () => {
  describe('기본 매칭 테스트', () => {
    it('텍스트에 부분문자열로 포함된 길이 2 이상 label이 1개일 때 key 반환', () => {
      const text = 'hello world'
      const elements = [{ key: 'greeting', label: 'hello' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'greeting')
    })

    it('라벨이 공백을 포함하고 정규화 후 매칭', () => {
      const text = '  hello   world  '
      const elements = [{ key: 'greeting', label: 'hello world' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'greeting')
    })
  })

  describe('한국어 라벨 테스트', () => {
    it('한국어 라벨 매칭', () => {
      const text = '안녕하세요 세계'
      const elements = [{ key: 'korean_greeting', label: '안녕하세요' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'korean_greeting')
    })

    it('한국어 대소문자 구분 없이 매칭', () => {
      const text = '안녕하세요'
      const elements = [{ key: 'greeting', label: '안녕하세요' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'greeting')
    })
  })

  describe('영어 라벨 테스트', () => {
    it('영어 대소문자 구분 없이 매칭', () => {
      const text = 'Hello World'
      const elements = [{ key: 'greeting', label: 'hello' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'greeting')
    })

    it('공백 축약 후 매칭', () => {
      const text = 'hello    world'
      const elements = [{ key: 'phrase', label: 'hello world' }]
      const result = matchElement(text, elements)
      assert.equal(result, 'phrase')
    })
  })

  describe('짧은 라벨 테스트 (길이 < 2)', () => {
    it('길이 1인 라벨은 매칭되지 않음', () => {
      const text = 'a'
      const elements = [{ key: 'short', label: 'a' }]
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })

    it('길이 2 미만 라벨은 후보에서 제외됨', () => {
      const text = 'hello a world'
      const elements = [
        { key: 'a', label: 'a' },
        { key: 'hello', label: 'hello' },
      ]
      const result = matchElement(text, elements)
      assert.equal(result, 'hello')
    })
  })

  describe('중복 라벨 테스트', () => {
    it('동일 label이 여러 후보에 있으면 undefined', () => {
      const text = 'hello world'
      const elements = [
        { key: 'greet1', label: 'hello' },
        { key: 'greet2', label: 'hello' },
      ]
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })

    it('가장 긴 후보가 아니라면 중복해도 key 반환', () => {
      const text = 'hello world test'
      const elements = [
        { key: 'greet1', label: 'hello' },
        { key: 'greet2', label: 'hello' },
        { key: 'phrase', label: 'hello world test' },
      ]
      const result = matchElement(text, elements)
      assert.equal(result, 'phrase')
    })
  })

  describe('최장 동률 테스트', () => {
    it('가장 긴 label이 여러 개면 undefined', () => {
      const text = 'hello world'
      const elements = [
        { key: 'greet', label: 'hello' },
        { key: 'world_tag', label: 'world' },
      ]
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })
  })

  describe('엣지 케이스', () => {
    it('빈 elements 배열', () => {
      const text = 'hello'
      const elements = []
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })

    it('null/undefined elements', () => {
      assert.equal(matchElement('hello', null), undefined)
      assert.equal(matchElement('hello', undefined), undefined)
    })

    it('매칭되는 후보가 없을 때', () => {
      const text = 'nothing matches'
      const elements = [{ key: 'found', label: 'something' }]
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })

    it('text가 짧고 label이 길어 매칭되지 않음', () => {
      const text = 'hi'
      const elements = [{ key: 'greeting', label: 'hello world' }]
      const result = matchElement(text, elements)
      assert.equal(result, undefined)
    })
  })
})
