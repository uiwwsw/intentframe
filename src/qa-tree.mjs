import { validSteps } from './test-runner.mjs'

export function gateItem(item, cases) {
  const checks = cases.filter((c) => c.item === item.id)
  if (!checks.length) return item
  const passed = checks.filter(
    (c) =>
      c.status === 'pass' &&
      (c.steps.length ? c.result?.by === 'browser' : c.result?.by === 'user'),
  ).length
  const total = checks.length
  const bad =
    checks.find((c) => c.status === 'blocked') ||
    checks.find((c) => c.status === 'fail')
  const reason = bad
    ? bad.title +
      ' · ' +
      (bad.result?.reason || (bad.status === 'blocked' ? '실행 불가' : '실패'))
    : '필수 테스트 ' + passed + '/' + total + ' 통과'
  const requiredTests = { passed, total, met: passed === total, reason }
  if (requiredTests.met) return { ...item, requiredTests }
  const baseFailed = ['fail', 'blocked'].includes(item.status)
  return {
    ...item,
    requiredTests,
    approved: false,
    eligible: false,
    confirmed: false,
    implementation:
      item.implementation === 'implemented' ? 'partial' : item.implementation,
    status: baseFailed ? item.status : bad?.status || 'review',
    reason: baseFailed ? item.reason : reason,
    repairable: baseFailed
      ? item.repairable
      : bad?.status === 'fail' && bad.result?.by === 'browser',
  }
}
export function qaCases(rows, items, version) {
  const versions = new Map(items.map((i) => [i.id, i.version]))
  const results = new Map()
  for (const row of rows)
    if (row.type === 'qa-result' && !results.has(row.caseKey))
      results.set(row.caseKey, row)
  return rows
    .filter((c) => c.type === 'qa-case' && versions.has(c.item))
    .map((c) => {
      const result = results.get(c.key)
      const current =
        result?.version === version &&
        result.itemVersion === versions.get(c.item)
      const status = result
        ? current
          ? result.status
          : 'stale'
        : c.steps.length
          ? 'pending'
          : 'manual'
      const manualOverride =
        status === 'pass' && c.steps.length && result?.by === 'user'
      return { ...c, result, status: manualOverride ? 'stale' : status }
    })
}

export function qaCriteria(items, itemId, message) {
  const fallback = [{ title: message.trim().slice(0, 220), steps: [] }]
  const matches = Array.isArray(items)
    ? items.filter((i) => i?.id === itemId)
    : []
  if (matches.length !== 1 || !Array.isArray(matches[0].criteria))
    return fallback
  const [item] = matches
  const normalized = []
  const seenTitles = new Set()

  for (const c of item.criteria) {
    if (!c?.title || typeof c.title !== 'string') continue

    // 유효하지 않은 steps는 수동 검증용 []로
    const steps = validSteps(c.steps) ? c.steps : []

    // 1~220자, 공백 제거, 중복 없이 정규화
    const title = c.title.trim().slice(0, 220)

    if (title && !seenTitles.has(title)) {
      seenTitles.add(title)
      normalized.push({ title, steps })

      if (normalized.length >= 8) break
    }
  }

  return normalized.length ? normalized : fallback
}
