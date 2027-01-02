export function normalizeLabels(labels) {
  return ['기획', '디자인', '개발'].filter(
    (l) => Array.isArray(labels) && labels.includes(l),
  )
}
export function filterTree(
  items,
  { label = '', query = '', sort = false, status = '', onMatch } = {},
) {
  const rank = (i) =>
    ['기획', '디자인', '개발', undefined].indexOf(i.labels?.[0])
  const term = query.trim().toLowerCase()
  function visit(list) {
    const result = []
    for (const item of list) {
      const children = visit(item.children || [])
      const labelMatch =
        !label ||
        (label === '미분류'
          ? !item.labels?.length
          : item.labels?.includes(label))
      const statusMatch = !status || item.status === status
      const queryMatch = [item.statement, item.expected].some((text) =>
        (text || '').toLowerCase().includes(term),
      )
      const hit = labelMatch && statusMatch && queryMatch
      if (hit) onMatch?.(item)
      if (hit || children.length) result.push({ ...item, children })
    }
    return sort ? result.sort((a, b) => rank(a) - rank(b)) : result
  }
  return visit(items)
}
