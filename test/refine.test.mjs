import { suggest } from '../src/refine.mjs'
import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'

describe('suggest', () => {
  describe('change - 동작 요청', () => {
    it('예매 버튼을 날짜 위로 옮겨줘 -> change', () => {
      const result = suggest('예매 버튼을 날짜 위로 옮겨줘')
      assert.equal(result.kind, 'change')
      assert.equal(result.statement, '예매 버튼을 날짜 위로 옮긴다.')
      assert.equal(result.question, '')
    })

    it('잔여 좌석을 보여줘 -> change', () => {
      const result = suggest('잔여 좌석을 보여줘')
      assert.equal(result.kind, 'change')
      assert.equal(result.statement, '잔여 좌석을 표시한다.')
      assert.equal(result.question, '')
    })
  })

  describe('scenario - 시나리오/플로우', () => {
    it('저장 → 완료 -> scenario', () => {
      const result = suggest('저장 → 완료')
      assert.equal(result.kind, 'scenario')
      assert.equal(result.statement, '저장 → 완료')
      assert.equal(result.question, '')
    })

    it('시작 -> 끝 -> scenario', () => {
      const result = suggest('시작 -> 끝')
      assert.equal(result.kind, 'scenario')
      assert.equal(result.statement, '시작 -> 끝')
      assert.equal(result.question, '')
    })
  })

  describe('ambiguous - 명시적 대상·결과 질문', () => {
    it('이 버튼 이렇게 해줘 -> ambiguous', () => {
      const result = suggest('이 버튼 이렇게 해줘')
      assert.equal(result.kind, 'ambiguous')
      assert.equal(result.statement, '이 버튼 이렇게 해줘')
      assert.equal(
        result.question,
        '어떤 대상을 어떻게 바꾸고 무엇으로 확인할까요?',
      )
    })
  })

  describe('requirement - 나머지 문장', () => {
    it('로그인 페이지 -> requirement', () => {
      const result = suggest('로그인 페이지')
      assert.equal(result.kind, 'requirement')
      assert.equal(result.statement, '로그인 페이지')
      assert.equal(result.question, '')
    })
  })

  describe('기타 케이스', () => {
    it('공백 처리 - 빈 문자열', () => {
      const result = suggest('   ')
      assert.equal(result.kind, 'requirement')
      assert.equal(result.statement, '')
      assert.equal(result.question, '')
    })
  })
})
