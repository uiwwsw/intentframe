export function verdict(items) {
  let total = items.length
  let passed = 0
  let failed = []
  let statusList = []

  for (const item of items) {
    if (item.status === 'pass') {
      passed++
    } else if (item.status === 'fail') {
      failed.push(item.id)
    }
    statusList.push(item.status)
  }

  let percent = total > 0 ? Math.floor((100 * passed) / total) : 0
  let complete = total > 0 && statusList.every((s) => s === 'pass')

  // Precedence: blocked > fail > review > unknown > pass
  let status = total === 0 ? 'unknown' : 'pass'
  if (statusList.includes('blocked')) {
    status = 'blocked'
  } else if (statusList.includes('fail')) {
    status = 'fail'
  } else if (statusList.includes('review')) {
    status = 'review'
  } else if (statusList.includes('unknown')) {
    status = 'unknown'
  }

  return { total, passed, percent, complete, failed, status }
}

export function repairDecision(items, settings, attempts, previous) {
  if (
    settings.mode !== 'auto' ||
    !settings.autoRepair ||
    attempts >= settings.maxRepairAttempts
  ) {
    return {
      retry: false,
      reason:
        attempts >= settings.maxRepairAttempts
          ? '자동 수정 한도에 도달했습니다.'
          : '자동 수정이 꺼져 있습니다.',
    }
  }

  const hasBlocked = items.some((item) => item.status === 'blocked')
  if (hasBlocked) {
    return { retry: false, reason: '실행 환경을 확인한 뒤 다시 검증하세요.' }
  }

  const failingItems = items.filter(
    (item) => item.status === 'fail' && item.repairable === true,
  )
  if (failingItems.length === 0) {
    return { retry: false, reason: '직접 검토할 항목이 남았습니다.' }
  }

  if (
    previous &&
    items.some(
      (i) =>
        i.skill?.critical &&
        i.status !== 'pass' &&
        previous.some((p) => p.id === i.id && p.status === 'pass'),
    )
  )
    return { retry: false, reason: '중요 구현 규칙 회귀 · 수정 중단' }
  if (settings.stopOnNoImprovement && previous) {
    const prevFailedCount = previous.filter(
      (item) => item.status === 'fail',
    ).length
    const currentFailedCount = items.filter(
      (item) => item.status === 'fail',
    ).length
    const regression = items.some((item) => {
      const prevItem = previous.find((p) => p.id === item.id)
      return prevItem && prevItem.status === 'pass' && item.status === 'fail'
    })

    if (currentFailedCount >= prevFailedCount || regression) {
      return { retry: false, reason: '개선 사항 없음 또는 회귀 발생' }
    }
  }

  return { retry: true, reason: '자동 복구 시도' }
}
