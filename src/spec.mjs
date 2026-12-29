export function document(text) {
  const fields = Object.create(null)
  const entries = []
  // Managed tree blocks have their own parser. Keep configuration line numbers.
  const lines = text
    .replace(
      /^<!-- intentframe:tree .+ -->\r?\n[\s\S]*?^<!-- \/intentframe:tree -->[ \t]*\r?$/gm,
      (block) => block.replace(/[^\n]/g, ''),
    )
    .split('\n')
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

  let inFencedBlock = false
  let inIntentframeRequestBlock = false
  let intentframeRequestKey = null

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const line = raw.trim()

    // intentframe:request block 처리
    if (!inFencedBlock && line === '<!-- intentframe:request -->') {
      inIntentframeRequestBlock = true
      intentframeRequestKey = currentKey || 'requirements'
      continue
    }
    if (inIntentframeRequestBlock && line === '<!-- /intentframe:request -->') {
      inIntentframeRequestBlock = false
      continue
    }
    if (inIntentframeRequestBlock) {
      if (!line) continue
      ;(fields[intentframeRequestKey] ??= []).push(raw)
      continue
    }

    // fenced code block 처리
    if (line.startsWith('```')) {
      inFencedBlock = !inFencedBlock
      continue
    }
    if (inFencedBlock) continue

    // # heading (단일 해시) - heading field
    if (line.startsWith('# ') && !line.startsWith('## ')) {
      const headingValue = line.slice(2).trim()
      ;(fields.heading ??= []).push(headingValue)
      continue
    }

    // ## heading - section key
    if (line.startsWith('## ')) {
      currentKey = normalizeKey(line.slice(3).trim())
      continue
    }

    // 불릿 라인 처리
    const content = line.replace(/^[-*+]\s+/, '').trim()
    if (!content) continue

    const setting = content.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.*)$/)
    if (setting) {
      entries.push({ key: setting[1], value: setting[2], line: i + 1 })
      continue
    }

    // Only parse colon pairs inside Basic/기본 정보/seo 섹션
    if (['basic', '기본 정보', 'seo'].includes(currentKey)) {
      const pair = content.match(/^([^:]+):\s*(.+)$/)
      if (pair) {
        const key = normalizeKey(pair[1].trim())
        const value = pair[2].trim()
        ;(fields[key] ??= []).push(value)
        continue
      }
    }

    // prose: key가 없을 때 'requirements' 사용
    const key = currentKey || 'requirements'
    ;(fields[key] ??= []).push(content)
  }
  return { fields, entries }
}

export function parse(text) {
  return document(text).fields
}
