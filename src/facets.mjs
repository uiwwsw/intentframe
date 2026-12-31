export function normalizeLabels(labels) {
  return ['기획', '디자인', '개발'].filter(
    (l) => Array.isArray(labels) && labels.includes(l),
  )
}
export function filterTree(
  items,
  { label = '', query = '', sort = false } = {},
) {
  const rank = (i) =>
    ['기획', '디자인', '개발', undefined].indexOf(i.labels?.[0])
  function visit(list) {
    const result = []
    for (const item of list) {
      const children = visit(item.children || [])
      const hit =
        (!label ||
          (label === '미분류'
            ? !item.labels?.length
            : item.labels?.includes(label))) &&
        [item.statement, item.expected].some((text) =>
          (text || '').toLowerCase().includes(query.trim().toLowerCase()),
        )
      if (hit || children.length) result.push({ ...item, children })
    }
    return sort ? result.sort((a, b) => rank(a) - rank(b)) : result
  }
  return visit(items)
}
