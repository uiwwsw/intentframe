// Match exact text first, then pair edits in source order only when unambiguous in count.
export function reconcile(previous, incoming) {
  const groups = new Map(),
    reserved = new Set(previous.map((x) => x.id))
  const result = Array(incoming.length)
  function group({ source, origin }) {
    const key = JSON.stringify([source, origin])
    if (!groups.has(key)) groups.set(key, { before: new Map(), pending: [] })
    return groups.get(key)
  }
  for (const old of previous)
    group(old).before.set(old.original ?? old.text, old)
  incoming.forEach((item, index) => {
    const { before, pending } = group(item)
    const raw = item.original ?? item.text
    const match = before.get(raw)
    if (!match) return pending.push(index)
    result[index] = {
      ...item,
      id: match.id,
      version:
        (match.version || 1) +
        Number(
          match.text !== item.text ||
            match.use !== item.use ||
            match.expected !== item.expected,
        ),
    }
    before.delete(raw)
  })
  for (const { before, pending } of groups.values()) {
    const edits = before.size === pending.length ? [...before.values()] : []
    pending.forEach((index, i) => {
      const item = incoming[index],
        old = edits[i]
      let id = item.id,
        n = 2
      while (!old && reserved.has(id)) id = item.id + '-' + n++
      reserved.add(id)
      result[index] = {
        ...item,
        id: old?.id || id,
        version: old ? (old.version || 1) + 1 : 1,
      }
    })
  }
  return result
}
