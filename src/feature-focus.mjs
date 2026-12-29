export function focusFeature({ focus, draft }) {
  if (document.documentElement.dataset.intentFocus) return
  const search = focus.trim()
  const check = (el) => {
    const text = el.textContent?.trim() || ''
    const label = el.getAttribute('aria-label')?.trim() || ''
    const placeholder = el.getAttribute('placeholder')?.trim() || ''
    if (text === search || label === search) return el
    if (placeholder === search) return el
    if (el.tagName === 'INPUT' && el.type === 'text' && el.labels) {
      for (const lbl of el.labels) {
        if (lbl.textContent?.trim() === search) return el
      }
    }
    if (el.tagName === 'TEXTAREA' && el.labels) {
      for (const lbl of el.labels) {
        if (lbl.textContent?.trim() === search) return el
      }
    }
  }
  function scan() {
    const el = Array.from(
      document.querySelectorAll(
        'input,textarea,button,a,[aria-label],h1,h2,h3,p,strong,span',
      ),
    ).find((el) => el.getClientRects().length && check(el))
    if (!el) return
    observer.disconnect()
    clearTimeout(timer)
    const rect = el.getBoundingClientRect()
    if (
      rect.bottom <= 0 ||
      rect.top >= innerHeight ||
      rect.right <= 0 ||
      rect.left >= innerWidth ||
      (draft && rect.bottom > innerHeight)
    )
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (
      draft &&
      !el.value &&
      (el.matches('input[type=text],textarea') ||
        (el.tagName === 'INPUT' && el.type === 'text')) &&
      !el.disabled &&
      !el.readOnly
    ) {
      el.value = draft
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    document.documentElement.dataset.intentFocus = 'found'
  }
  const observer = new MutationObserver(scan)
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
  })
  const timer = setTimeout(() => {
    observer.disconnect()
    document.documentElement.dataset.intentFocus = 'missing'
  }, 5000)
  scan()
}
