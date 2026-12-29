// Match exact text first (only when unambiguous: exactly 1 in previous and 1 in incoming).
// Then stable explicit ID match (only for outline origin, not user where IDs are text-based).
// Avoid pairing 2+ fully changed items in order; if ambiguous, assign new IDs.
// Don't auto-match duplicate texts. Preserve IDs for reorder, single edit, outline keys.
export function reconcile(previous, incoming) {
  const groups = new Map(),
    reserved = new Set(previous.map((x) => x.id))
  const result = Array(incoming.length)

  function group({ source, origin }) {
    const key = JSON.stringify([source, origin])
    if (!groups.has(key))
      groups.set(key, { before: new Map(), byId: new Map(), pending: [] })
    return groups.get(key)
  }

  // Build before maps: text -> array of items (to detect duplicates)
  // and id -> item (for stable ID matching, outline origin only)
  for (const old of previous) {
    const g = group(old)
    const raw = old.original ?? old.text
    if (!g.before.has(raw)) g.before.set(raw, [])
    g.before.get(raw).push(old)
    if (old.id && old.origin === 'outline') g.byId.set(old.id, old)
  }

  // First pass: exact text match (only when unambiguous)
  incoming.forEach((item, index) => {
    const { before, pending } = group(item)
    const raw = item.original ?? item.text
    const matches = before.get(raw) || []

    if (matches.length === 1) {
      const match = matches[0]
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
      // Remove this matched item from before
      before.set(raw, matches.slice(1))
      if (match.id) group(item).byId.delete(match.id)
      return
    }

    // Ambiguous or no match - defer
    pending.push(index)
  })

  // Second pass: stable explicit ID match (only for outline origin)
  incoming.forEach((item, index) => {
    if (result[index]) return // already matched
    if (item.origin !== 'outline') return // user origin: IDs are text-based, not explicit
    const { byId, pending } = group(item)
    if (item.id && byId.has(item.id)) {
      const match = byId.get(item.id)
      // Check if this ID is still available (not already matched via text)
      const raw = match.original ?? match.text
      const matches = group(item).before.get(raw) || []
      const stillAvailable = matches.some((m) => m.id === match.id)
      if (stillAvailable) {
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
        // Remove from both maps
        byId.delete(item.id)
        if (matches.length === 1) {
          group(item).before.delete(raw)
        } else {
          group(item).before.set(
            raw,
            matches.filter((m) => m.id !== match.id),
          )
        }
        return
      }
    }
    // Not matched - stays in pending (already there from first pass)
  })

  // Third pass: unambiguous single edit pairing
  for (const { before, pending } of groups.values()) {
    // Count total remaining unmatched in before
    let totalBefore = 0
    for (const arr of before.values()) totalBefore += arr.length

    if (pending.length === 1 && totalBefore === 1) {
      const index = pending[0]
      const item = incoming[index]
      // Find the single remaining old item
      let old = null
      let oldRaw = null
      for (const [raw, arr] of before.entries()) {
        if (arr.length > 0) {
          old = arr[0]
          oldRaw = raw
          break
        }
      }
      if (old) {
        result[index] = {
          ...item,
          id: old.id,
          version: (old.version || 1) + 1,
        }
        // Remove the matched item from before
        const arr = before.get(oldRaw)
        if (arr.length === 1) before.delete(oldRaw)
        else before.set(oldRaw, arr.slice(1))
        continue
      }
    }

    // Otherwise assign new IDs for all pending
    pending.forEach((index) => {
      if (result[index]) return
      const item = incoming[index]
      let id = item.id
      let n = 2
      while (reserved.has(id)) id = item.id + '-' + n++
      reserved.add(id)
      result[index] = {
        ...item,
        id,
        version: 1,
      }
    })
  }

  return result
}
