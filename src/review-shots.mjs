// Prioritize the final state of the requested interactions over general page views.
export function reviewShots(records, items, limit = 8) {
  if (
    !Array.isArray(records) ||
    !Array.isArray(items) ||
    !Number.isInteger(limit) ||
    limit <= 0
  )
    return []
  const ids = new Set(items.map((i) => i.id))
  const shots = new Map()
  function add(record, digest, item) {
    if (typeof digest !== 'string' || !digest || shots.size >= limit) return
    const variant = record.variant || ''
    const key = JSON.stringify([item, variant, digest])
    if (!shots.has(key))
      shots.set(key, item ? { variant, digest, item } : { variant, digest })
  }
  for (const r of records) {
    for (const test of r?.lifecycle?.tests || []) {
      if (test && ids.has(test.id)) add(r, test.image, test.id)
    }
  }
  for (const r of records) add(r, r?.actual)
  return [...shots.values()]
}
