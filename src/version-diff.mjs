// Also serialized for Studio. Each sibling list has unique requirement IDs.
// The longest increasing subsequence of old indices is the unchanged order.
export function diffVersions(before = [], after = []) {
  function index(items) {
    const nodes = new Map()
    function visit(list, parent, path) {
      list.forEach(({ id, text, expected, children }, index) => {
        nodes.set(id, { parent, value: { text, expected, path, index } })
        visit(children || [], id, [...path, text])
      })
    }
    visit(items, null, [])
    return nodes
  }
  const prev = index(before),
    next = index(after)
  const groups = new Map(),
    moved = new Set()
  for (const [id, node] of next) {
    if (!prev.has(id)) continue
    if (prev.get(id).parent !== node.parent) moved.add(id)
    else {
      if (!groups.has(node.parent)) groups.set(node.parent, [])
      groups.get(node.parent).push(id)
    }
  }
  for (const ids of groups.values()) {
    const tails = [],
      links = new Map()
    for (const id of ids) {
      let lo = 0,
        hi = tails.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (prev.get(tails[mid]).value.index < prev.get(id).value.index)
          lo = mid + 1
        else hi = mid
      }
      links.set(id, tails[lo - 1])
      tails[lo] = id
      moved.add(id)
    }
    for (let id = tails.at(-1); id !== undefined; id = links.get(id))
      moved.delete(id)
  }
  const changes = []
  for (const id of new Set([...next.keys(), ...prev.keys()])) {
    const before = prev.get(id)?.value ?? null,
      after = next.get(id)?.value ?? null
    const push = (kind) => changes.push({ kind, id, before, after })
    if (!before) push('add')
    else if (!after) push('remove')
    else {
      if (before.text !== after.text || before.expected !== after.expected)
        push('edit')
      if (moved.has(id)) push('move')
    }
  }
  return changes
}
