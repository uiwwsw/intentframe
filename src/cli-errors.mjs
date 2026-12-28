export function cliFailure(result) {
  const { error, status, stderr, stdout } = result
  const code = error?.code
  const signal = result.signal ?? error?.signal
  const output =
    String(stderr || '').slice(-4096) + ' ' + String(stdout || '').slice(-4096)

  if (code === 'ENOENT') {
    return {
      code: 'missing',
      message: 'CLI를 찾을 수 없습니다. 설치가 필요합니다.',
    }
  }

  if (code === 'ETIMEDOUT' || signal === 'SIGTERM' || signal === 'SIGKILL') {
    return { code: 'timeout', message: 'CLI 실행이 시간 초과되었습니다.' }
  }

  if (status === 0) return null
  if (
    status === 429 ||
    /\b429\b|quota.{0,16}(exceeded|exhausted)|(?:usage|rate)[ _-]?limit|resource_exhausted/i.test(
      output,
    )
  ) {
    return { code: 'limit', message: 'API 사용량 한도에 도달했습니다.' }
  }

  if (
    status === 401 ||
    status === 403 ||
    /unauthorized|authentication ?expired|not ?logged ?in|login|log in|sign ?in|token expired|\b401\b/i.test(
      output,
    )
  ) {
    return { code: 'auth', message: '인증이 필요하거나 만료되었습니다.' }
  }

  if (/unknown.?option|unknown.?argument/i.test(output)) {
    return { code: 'option', message: '알 수 없는 CLI 옵션입니다.' }
  }

  return { code: 'failed', message: 'CLI 실행이 실패했습니다.' }
}
