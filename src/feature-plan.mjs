export const featureInstruction = `Read the web app source and verification requirements. For each requirement with a distinct state, output an executable entry state as JSON {items:[{id,url,label,seed,focus,draft}]}.
- id: the REQ-xxx value passed in
- url: same page path + only the query/hash the code actually reads
- label: one-line Korean description
- seed: if used, window.intentFrame.store keys actually used -> JSON object; empty object {} if none; selection/save dialogs show target and example history
- focus: exact aria-label, placeholder, or visible text of a single real element
- draft: example string shown if focus is an input
- Omit non-reproducible features (real email, payment, etc.). No auto-click or auto-submit.`

export function candidateStates(items, requirements) {
  if (!Array.isArray(items) || !Array.isArray(requirements)) return []
  const reqIdCount = new Map()
  for (const r of requirements)
    if (r?.id) reqIdCount.set(r.id, (reqIdCount.get(r.id) || 0) + 1)
  const validReqIds = new Set()
  for (const [id, count] of reqIdCount) if (count === 1) validReqIds.add(id)
  const itemIdCount = new Map()
  for (const item of items)
    if (item && typeof item === 'object')
      itemIdCount.set(item.id, (itemIdCount.get(item.id) || 0) + 1)
  const duplicateItemIds = new Set()
  for (const [id, count] of itemIdCount) if (count > 1) duplicateItemIds.add(id)
  const out = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    if (duplicateItemIds.has(item.id)) continue
    if (!validReqIds.has(item.id)) continue
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    const url = typeof item.url === 'string' ? item.url.trim() : ''
    if (!label || !url) continue
    out.push({
      id: item.id,
      url,
      label,
      seed: item.seed,
      focus: item.focus,
      draft: item.draft,
    })
    if (out.length >= 100) break
  }
  return out
}
