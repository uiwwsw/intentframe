export function requestStatus(r, records) {
  let kind
  if (r.kind === 'qa') {
    kind = 'QA 수정'
  } else if (r.kind === 'feature') {
    kind = '신규 기능'
  } else if (r.kind === 'plan' || (r.additions && r.additions.length)) {
    kind = '추가 기획'
  } else {
    kind = 'QA 수정'
  }

  if (records.some((x) => x.type === 'intake' && x.request === r.key))
    return { kind, pending: false, label: '요구사항 등록' }
  if (!r.execute) {
    const hasExecutedConnection = records.some(
      (x) => x.execute && x.originRequest === r.key,
    )
    return {
      kind,
      pending: !hasExecutedConnection,
      label: hasExecutedConnection ? '실행 요청으로 연결됨' : '보관 중',
    }
  }

  const children = records.filter((x) => x.request === r.key)
  const failureChild = children.find((c) => c.type === 'failure')
  const resultChild = children.find((c) => c.type === 'result')
  const verificationChild = children.find((c) => c.type === 'verification')

  if (children.some((c) => c.type === 'reuse') && !resultChild)
    return { kind, pending: false, label: '기존 요청과 동일' }
  if (
    children.some((c) => c.type === 'outline-proposal') &&
    !children.some((c) => c.type === 'outline-saved') &&
    !failureChild
  )
    return { kind, pending: true, label: '구현 범위 확인 대기' }
  if (failureChild) {
    return { kind, pending: false, label: '실행 실패' }
  }
  if (resultChild && resultChild.failures && resultChild.failures.length > 0) {
    return { kind, pending: false, label: '수정 필요' }
  }
  if (
    resultChild &&
    verificationChild &&
    verificationChild.summary &&
    verificationChild.summary.complete
  ) {
    return { kind, pending: false, label: '검증 완료' }
  }
  if (resultChild) {
    return { kind, pending: false, label: '검토 필요' }
  }

  return { kind, pending: false, label: '결과 대기' }
}
