// Extract literal UI evidence only. Never import or evaluate the application.
function literal(value = '') {
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text || /[{}<>\[\]`]/.test(text) || text.length > 110) return ''
  return text.replaceAll('&amp;', '&').replaceAll('&nbsp;', ' ')
}
function attribute(tag, name) {
  return (
    tag.match(
      new RegExp('\\s' + name + '\\s*=\\s*(["\'])(.*?)\\1', 'i'),
    )?.[2] || ''
  )
}
export function draftPage(id, file, source) {
  const clean = source
    .replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '')
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' ')
  const facts = new Set()
  let title = ''
  const add = (line) => {
    if (facts.size < 40) facts.add('- ' + line)
  }
  for (const match of clean.matchAll(
    /<(h[1-6]|button|a|Link|label)\b((?:[^>{]|\{[^{}]*\})*)>([^]*?)<\/\1\s*>/gi,
  )) {
    const [, tag, props, body] = match
    const label = literal(body) || literal(attribute(props, 'aria-label'))
    if (!label) continue
    if (/^h/i.test(tag)) {
      title ||= label
      add('제목에 “' + label + '” 문구를 표시한다.')
    } else if (/^button$/i.test(tag))
      add('버튼에 “' + label + '” 문구를 표시한다.')
    else if (/^label$/i.test(tag))
      add('입력 항목에 “' + label + '” 레이블을 표시한다.')
    else {
      const path = attribute(props, 'href').split(/[?#]/)[0]
      if (/^(?!\/\/)[\p{L}\p{N}_.~/-]{1,120}$/u.test(path))
        add('링크 “' + label + '”의 대상은 ' + path + ' 이다.')
    }
  }
  for (const [tag] of clean.matchAll(
    /<(?:input|textarea|select|img)\b[^>]*>/gi,
  )) {
    if (/\btype\s*=\s*["']?hidden\b|\shidden\b/i.test(tag)) continue
    if (/^<img/i.test(tag)) {
      const alt = literal(attribute(tag, 'alt'))
      if (alt) add('이미지 대체 텍스트는 “' + alt + '”이다.')
      continue
    }
    const field = literal(
      attribute(tag, 'aria-label') ||
        attribute(tag, 'placeholder') ||
        attribute(tag, 'name'),
    )
    if (field) add('입력란 “' + field + '”을 제공한다.')
  }
  const route = id.slice(6) || '/'
  return [
    '# ' + (title || route),
    '',
    '## 요구사항',
    '- ' + route + ' 화면의 기존 기능을 유지한다.',
    ...(facts.size ? ['', '## 완료 조건', ...facts] : []),
    '',
    '## 참고 자료',
    '- 원본 파일 ' + file,
    '- ' +
      (facts.size
        ? '코드에서 찾은 화면 요소를 기준으로 작성한 초안입니다.'
        : '정적으로 확인한 화면 요소가 없습니다.'),
    '- 로그인 권한, 저장 결과, 오류 처리 등 실제 동작은 확인 후 요구사항에 추가하세요.',
    '',
  ].join('\n')
}
