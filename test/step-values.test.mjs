import { describe, it } from 'node:test'
import assert from 'node:assert'
import { validSteps } from '../src/test-runner.mjs'

describe('step-values.test.mjs: validSteps에 value, count, url 검증', () => {
  it('value: 접근성 label과 기대 문자열 2개 인자를 허용', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['value', 'Email', 'test@example.com'],
      ]),
      true,
    )
  })

  it('count: 정확한 화면 문구와 10진 문자열 수 2개 인자를 허용', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '3'],
      ]),
      true,
    )
  })

  it('url: 로컬 상대 경로(/로 시작, 쿼리·해시 포함) 1개 인자를 허용', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/dashboard?tab=1#section'],
      ]),
      true,
    )
  })

  it('value: 인자 개수 부족 시 거부', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['value', 'Email'],
      ]),
      false,
    )
  })

  it('count: 인자 개수 부족 시 거부', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item'],
      ]),
      false,
    )
  })

  it('url: 인자 개수 초과 시 거부', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/path', 'extra'],
      ]),
      false,
    )
  })

  it('count: 음수나 소수 문자열 거부 (validSteps 레벨에서 거부)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '-1'],
      ]),
      false,
    )
  })

  it('url: 외부 URL(http://, https://) 거부 (validSteps 레벨에서 거부)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', 'https://example.com'],
      ]),
      false,
    )
  })

  it('url: // 이중 슬래시 거부 (validSteps 레벨에서 거부)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '//example.com'],
      ]),
      false,
    )
  })

  it('url: 역슬래시 포함 거부 (validSteps 레벨에서 거부)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/path\\bad'],
      ]),
      false,
    )
  })

  it('value, count, url: 최종 단계 조건으로 허용', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['value', 'Email', 'test@example.com'],
      ]),
      true,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '5'],
      ]),
      true,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/page'],
      ]),
      true,
    )
  })

  it('value, count, url: 중간 단계에 와도 통과 (최종 단계만 체크)', () => {
    // 현재 validSteps 로직은 마지막 단계만 체크하므로 중간 단계도 가능
    assert.strictEqual(
      validSteps([
        ['value', 'Email', 'test@example.com'],
        ['show', 'Success'],
      ]),
      true,
    )
  })

  it('count: 유효하지 않은 숫자 형식 거부 (validSteps 레벨)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '00'], // leading zero
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '1000000'], // 6자리 초과
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', 'abc'], // 숫자 아님
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Button'],
        ['count', 'Item', '-1'], // 음수
      ]),
      false,
    )
  })

  it('url: 유효하지 않은 경로 형식 거부 (validSteps 레벨)', () => {
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', 'dashboard'], // / 로 시작하지 않음
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '//example.com'], // 이중 슬래시
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/path\\bad'], // 역슬래시
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', '/path\x00bad'], // 제어문자
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', 'https://example.com'], // 외부 URL
      ]),
      false,
    )
    assert.strictEqual(
      validSteps([
        ['click', 'Link'],
        ['url', 'http://example.com'], // 외부 URL
      ]),
      false,
    )
  })

  it('빈 단계 배열 거부', () => {
    assert.strictEqual(validSteps([]), false)
  })

  it('10단계 초과 거부', () => {
    const steps = Array.from({ length: 11 }, (_, i) => ['click', `Btn${i}`])
    steps[10] = ['show', 'Done']
    assert.strictEqual(validSteps(steps), false)
  })
})
