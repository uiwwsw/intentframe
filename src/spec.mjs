export function parse(text) {
  const result = Object.create(null)
  const lines = text.split('\n')
  let currentKey = null

  const keyMap = {
    path: 'path',
    경로: 'path',
    title: 'title',
    타이틀: 'title',
    제목: 'title',
    visibility: 'visibility',
    '페이지 유형': 'visibility',
    robots: 'robots',
    '검색엔진 색인': 'robots',
    description: 'description',
    설명: 'description',
    requirements: 'requirements',
    요구사항: 'requirements',
    기능: 'requirements',
    features: 'requirements',
    design: 'design',
    디자인: 'design',
    api: 'api',
    API: 'api',
    dependencies: 'dependencies',
    의존성: 'dependencies',
    acceptance: 'acceptance',
    '완료 조건': 'acceptance',
    owns: 'owns',
    소유: 'owns',
    references: 'references',
    '참고 자료': 'references',
    policy: 'policy',
    정책: 'policy',
  }

  function normalizeKey(key) {
    key = key.toLowerCase()
    return Object.hasOwn(keyMap, key) ? keyMap[key] : key
  }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('# ')) continue
    if (line.startsWith('## ')) {
      currentKey = normalizeKey(line.slice(3).trim())
      continue
    }
    const content = line.replace(/^[-*+]\s+/, '').trim()
    if (!content) continue
    let key = currentKey,
      value = content
    if (!key || ['basic', '기본 정보', 'seo'].includes(key)) {
      const pair = content.match(/^([^:]+):\s*(.+)$/)
      if (!pair) continue
      key = normalizeKey(pair[1].trim())
      value = pair[2].trim()
    }
    if (value) (result[key] ??= []).push(value)
  }
  return result
}
