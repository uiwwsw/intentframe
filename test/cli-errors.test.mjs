import { describe, test } from 'node:test'
import { strict as assert } from 'node:assert/strict'
import { cliFailure } from '../src/cli-errors.mjs'

describe('cliFailure', () => {
  const cases = [
    {
      name: 'ENOENT returns missing',
      result: {
        error: { code: 'ENOENT' },
        status: null,
        stderr: '',
        stdout: '',
      },
      expected: {
        code: 'missing',
        message: 'CLI를 찾을 수 없습니다. 설치가 필요합니다.',
      },
    },
    {
      name: 'ETIMEDOUT returns timeout',
      result: {
        error: { code: 'ETIMEDOUT' },
        status: null,
        stderr: '',
        stdout: '',
      },
      expected: { code: 'timeout', message: 'CLI 실행이 시간 초과되었습니다.' },
    },
    {
      name: 'SIGTERM without a timer reports interruption',
      result: {
        error: { signal: 'SIGTERM' },
        status: null,
        stderr: '',
        stdout: '',
      },
      expected: {
        code: 'interrupted',
        message: 'CLI 프로세스가 종료되었습니다.',
      },
    },
    {
      name: 'SIGKILL without a timer reports interruption',
      result: {
        error: { signal: 'SIGKILL' },
        status: null,
        stderr: '',
        stdout: '',
      },
      expected: {
        code: 'interrupted',
        message: 'CLI 프로세스가 종료되었습니다.',
      },
    },
    {
      name: '401 status returns auth',
      result: { error: null, status: 401, stderr: '', stdout: '' },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: '403 status returns auth',
      result: { error: null, status: 403, stderr: '', stdout: '' },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: 'login in stderr returns auth',
      result: {
        error: null,
        status: 401,
        stderr: 'Please login first',
        stdout: '',
      },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: 'sign in stdout returns auth',
      result: {
        error: null,
        status: 200,
        stderr: '',
        stdout: 'Please sign in to continue',
      },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: 'unauthorized in stderr returns auth',
      result: { error: null, status: 500, stderr: 'unauthorized', stdout: '' },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: 'authentication expired returns auth',
      result: {
        error: null,
        status: 200,
        stderr: 'authentication expired',
        stdout: '',
      },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: 'not logged in returns auth',
      result: { error: null, status: 200, stderr: 'not logged in', stdout: '' },
      expected: { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' },
    },
    {
      name: '429 status returns limit',
      result: { error: null, status: 429, stderr: '', stdout: '' },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'rate limit in stderr returns limit',
      result: {
        error: null,
        status: 200,
        stderr: 'Rate limit exceeded',
        stdout: '',
      },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: '429 in output returns limit',
      result: { error: null, status: 200, stderr: 'error: 429', stdout: '' },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'quota exceeded returns limit',
      result: {
        error: null,
        status: 200,
        stderr: 'quota exceeded',
        stdout: '',
      },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'usage_limit_reached returns limit',
      result: {
        error: null,
        status: 200,
        stderr: 'usage_limit_reached',
        stdout: '',
      },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'rate_limit_error returns limit',
      result: {
        error: null,
        status: 200,
        stderr: 'rate_limit_error',
        stdout: '',
      },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'usage limit in stderr returns limit',
      result: {
        error: null,
        status: 403,
        stderr: 'Usage limit exceeded',
        stdout: '',
      },
      expected: { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' },
    },
    {
      name: 'unknown option returns option',
      result: {
        error: null,
        status: 1,
        stderr: "error: unknown option '--invalid'",
        stdout: '',
      },
      expected: { code: 'option', message: '알 수 없는 CLI 옵션입니다.' },
    },
    {
      name: 'unknown argument returns option',
      result: {
        error: null,
        status: 1,
        stderr: 'error: unknown argument',
        stdout: '',
      },
      expected: { code: 'option', message: '알 수 없는 CLI 옵션입니다.' },
    },
    {
      name: 'Generic non-zero status returns failed',
      result: { error: null, status: 1, stderr: 'Some error', stdout: '' },
      expected: { code: 'failed', message: 'CLI 실행이 실패했습니다.' },
    },
  ]

  for (const { name, result, expected } of cases) {
    test(name, () => {
      const failure = cliFailure(result)
      assert.equal(failure.code, expected.code)
      assert.equal(failure.message, expected.message)
    })
  }

  test('do not persist command output in error reports', () => {
    const error = cliFailure({ status: 1, stderr: '429 secret-account-data' })
    assert.equal(error.code, 'limit')
    assert.doesNotMatch(JSON.stringify(error), /secret-account-data/)
  })

  test('Status 0 returns null', () => {
    const failure = cliFailure({
      error: null,
      status: 0,
      stderr: '',
      stdout: 'Success 429',
    })
    assert.equal(failure, null)
  })

  test('Combined stdout+stderr check', () => {
    const failure = cliFailure({
      error: null,
      status: 200,
      stderr: 'Rate',
      stdout: 'limit exceeded',
    })
    assert.equal(failure.code, 'limit')
  })
})
