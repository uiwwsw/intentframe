export function materialKind(name) {
  const lowerName = name.toLowerCase()
  const isImageFile = name.match(/\.(png|jpeg|jpg|webp)$/i)

  if (!isImageFile) {
    return 'plan'
  }

  const designIndicators = [
    '시안',
    '디자인',
    'design',
    'mockup',
    '@2x',
    '@3x',
    '@4x',
  ]
  const hasDesignIndicator = designIndicators.some((indicator) =>
    lowerName.includes(indicator.toLowerCase()),
  )

  if (hasDesignIndicator) {
    return 'design'
  }

  return 'requirements'
}

export function picker(id, hint) {
  return (
    '<div class="attachRow"><label class="pick" title="파일 첨부 · ' +
    hint +
    '"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M21 11 12 20a6 6 0 0 1-8.5-8.5L13 2a4 4 0 0 1 5.7 5.7L9 17.4a2 2 0 0 1-2.8-2.8L16 4.8"/></svg>파일 첨부<input type="file" multiple id="' +
    id +
    '" aria-label="파일 첨부"></label><small>' +
    hint +
    '</small></div>'
  )
}

export function receiveFiles(box, field, enabled, add) {
  box.ondragover = (e) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    if (enabled()) box.classList.add('receiving')
  }
  box.ondragleave = (e) => {
    if (!box.contains(e.relatedTarget)) box.classList.remove('receiving')
  }
  box.ondrop = (e) => {
    box.classList.remove('receiving')
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    if (enabled()) add(Array.from(e.dataTransfer.files))
  }
  field.onpaste = (e) => {
    if (!e.clipboardData.files.length) return
    e.preventDefault()
    if (enabled()) add(Array.from(e.clipboardData.files))
  }
}
