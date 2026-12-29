import { validSteps } from './test-runner.mjs'

// History is newest first. A result belongs to one check on one build.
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
      return { ...c, result, status }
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
