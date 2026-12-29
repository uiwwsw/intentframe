export function reviewRail({ host, pages, excluded, locked, change, open }) {
  const state = new Map()
  function getState(k) {
    return state.has(k) ? state.get(k) : state.set(k, { open: true }).get(k)
  }
  function hasChildren(i) {
    return i.children && i.children.length > 0
  }
  function collectSubtree(i, keys = []) {
    keys.push(i.key)
    if (hasChildren(i)) {
      for (const c of i.children) collectSubtree(c, keys)
    }
    return keys
  }
  function updateExcluded(item, checked, ancestors) {
    if (checked) for (const p of ancestors) excluded.delete(p.key)
    for (const key of collectSubtree(item)) {
      if (checked) excluded.delete(key)
      else if (!locked.has(key)) excluded.add(key)
    }
  }
  function isPartiallyExcluded(item) {
    const keys = collectSubtree(item)
    return (
      keys.some((k) => excluded.has(k)) && keys.some((k) => !excluded.has(k))
    )
  }
  function renderItem(item, page, depth = 0, ancestors = []) {
    const row = document.createElement('div')
    row.className = 'branchRow'
    row.style.marginLeft = depth ? '14px' : '0'
    row.dataset.key = item.key
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.className = 'branchCheck'
    cb.checked = !excluded.has(item.key)
    cb.disabled = locked.has(item.key)
    cb.indeterminate = isPartiallyExcluded(item)
    cb.setAttribute('aria-label', item.statement)
    if (hasChildren(item)) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('aria-expanded', String(getState(item.key).open))
      btn.setAttribute(
        'aria-label',
        `${getState(item.key).open ? '접기' : '펼치기'}: ${item.statement}`,
      )
      btn.addEventListener('click', () => {
        getState(item.key).open = !getState(item.key).open
        redraw()
      })
      row.appendChild(btn)
    }
    row.appendChild(cb)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'branchTitle'
    btn.textContent = item.statement
    btn.addEventListener('click', () => open(item, page))
    row.appendChild(btn)
    const childAncestors = [...ancestors, item]
    if (hasChildren(item) && getState(item.key).open) {
      for (const c of item.children)
        row.appendChild(renderItem(c, page, depth + 1, childAncestors))
    }
    cb.addEventListener('change', () => {
      updateExcluded(item, cb.checked, ancestors)
      redraw()
      change()
    })
    return row
  }
  function redraw() {
    const focus = document.activeElement,
      scroll = host.scrollTop
    const key = focus?.closest('.branchRow')?.dataset.key
    host.replaceChildren()
    for (const page of pages) {
      const pd = document.createElement('div')
      pd.className = 'pageRow'
      pd.textContent = `${page.title} — ${page.path}`
      host.appendChild(pd)
      for (const item of page.items)
        host.appendChild(renderItem(item, page, 0, []))
    }
    host.scrollTop = scroll
    if (key)
      Array.from(host.querySelectorAll('.branchRow'))
        .find((row) => row.dataset.key === key)
        ?.querySelector(focus.matches('input') ? 'input' : '[aria-expanded]')
        ?.focus({ preventScroll: true })
  }
  redraw()
  return redraw
}
