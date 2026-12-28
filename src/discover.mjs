// Only literal UI labels are candidates. Never evaluate expressions or surface input values.
export function discover(source, documented) {
  const candidates = [],
    seen = new Set()
  const text = source.replace(
    /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (x) => x.replace(/[^\n]/g, ' '),
  )
  const docs = documented.map((s) => s.toLowerCase())
  for (const m of text.matchAll(/<([a-z][\w-]*)\b([^<>]{0,2048})>/gi)) {
    const tag = m[1].toLowerCase(),
      attrs = m[2]
    const attr = (name) =>
      attrs.match(
        new RegExp('\\s' + name + '\\s*=\\s*["\\x27]([^"\\x27]+)["\\x27]', 'i'),
      )?.[1]
    if (
      tag === 'a' &&
      (!attr('href') || /^(#\s*$|javascript:)/i.test(attr('href')))
    )
      continue
    const body = ['button', 'a'].includes(tag)
      ? text
          .slice(m.index + m[0].length, m.index + m[0].length + 160)
          .match(/^([^<]+)<\/(button|a)>/i)?.[1]
      : undefined
    const label = (
      attr('aria-label') || (tag === 'input' ? attr('placeholder') : body)
    )
      ?.trim()
      .replace(/\s+/g, ' ')
    if (
      !label ||
      label.length > 120 ||
      /[{}<>]|https?:\/\/|secret|api[_-]?key|password|token[_=-]|[A-Za-z0-9_-]{32}/i.test(
        label,
      )
    )
      continue
    const key = label.toLowerCase()
    if (seen.has(key) || docs.some((s) => s.includes(key))) continue
    seen.add(key)
    candidates.push({
      label,
      tag,
      line: text.slice(0, m.index).split('\n').length,
    })
    if (candidates.length === 40) break
  }
  return candidates
}
