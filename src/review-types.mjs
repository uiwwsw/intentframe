const STATUS_PRIORITY = [
  'changes',
  'fail',
  'blocked',
  'stale',
  'manual',
  'pending',
  'pass',
]

export function reviewSummary(checks, opinions = [], design = null) {
  const kinds = ['기능', '기획', '디자인']
  const summary = {}

  const kindMap = {
    기능: new Map(),
    기획: new Map(),
    디자인: new Map(),
  }

  // 1. Process checks
  for (const check of checks || []) {
    const targetKinds = check.kinds || ['기능']
    for (const kind of targetKinds) {
      if (kindMap[kind]) {
        const current = kindMap[kind].get(check.key)
        kindMap[kind].set(check.key, getHigherPriority(current, check.status))
      }
    }
  }

  // 2. Process opinions (latest per kind)
  const seenKinds = new Set()
  for (const opinion of opinions || []) {
    if (!seenKinds.has(opinion.kind)) {
      seenKinds.add(opinion.kind)
      const kind = opinion.kind
      if (kindMap[kind]) {
        // Opinion uses a special key to not collide with checks
        kindMap[kind].set('__opinion__', opinion.status)
      }
    }
  }

  // 3. Process design
  if (design && design.status) {
    kindMap['디자인'].set('__design__', design.status)
  }

  // 4. Summarize
  for (const kind of kinds) {
    const items = Array.from(kindMap[kind].values())
    if (items.length === 0) {
      summary[kind] = { total: 0, passed: 0, status: 'pending' }
      continue
    }

    let finalStatus = items[0]
    let passedCount = 0

    for (const status of items) {
      finalStatus = getHigherPriority(finalStatus, status)
      if (status === 'pass') {
        passedCount++
      }
    }

    summary[kind] = {
      total: items.length,
      passed: passedCount,
      status: finalStatus,
    }
  }

  return summary
}

function getHigherPriority(s1, s2) {
  if (!s1) return s2
  if (!s2) return s1
  const p1 = STATUS_PRIORITY.indexOf(s1)
  const p2 = STATUS_PRIORITY.indexOf(s2)

  // If status is not in priority list, treat it as lowest priority
  const val1 = p1 === -1 ? 999 : p1
  const val2 = p2 === -1 ? 999 : p2

  return val1 <= val2 ? s1 : s2
}
