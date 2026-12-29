// The outline owns the order. Verification owns status, including checks
// collected directly from attachments that have no editable outline node.
export function requirementTree(page) {
  const items = page.verification.items
  const remaining = new Map(items.map((i) => [i.id, i]))
  const bySource = new Map(items.map((i) => [i.source, i]))
  function branch(item, children) {
    const passed =
      Number(item.status === 'pass' && !item.stale) +
      children.reduce((n, c) => n + c.passed, 0)
    const total = 1 + children.reduce((n, c) => n + c.total, 0)
    const states = [
      item.stale ? 'review' : item.status,
      ...children.map((c) => c.state),
    ]
    const state = states.includes('fail')
      ? 'fail'
      : passed === total
        ? 'pass'
        : states.every((s) => s === 'unknown')
          ? 'unknown'
          : 'review'
    return { item, children, passed, total, state }
  }
  function walk(nodes) {
    return nodes.flatMap((node) => {
      const item = bySource.get(page.file + '#' + node.key)
      const children = walk(node.children || [])
      return item && remaining.delete(item.id)
        ? [branch(item, children)]
        : children
    })
  }
  const roots = walk(page.outline?.items || [])
  for (const item of items) {
    if (item.parent || !remaining.delete(item.id)) continue
    const children = items.filter(
      (c) => c.parent === item.id && remaining.delete(c.id),
    )
    roots.push(
      branch(
        item,
        children.map((c) => branch(c, [])),
      ),
    )
  }
  for (const item of remaining.values()) roots.push(branch(item, []))
  return roots
}
