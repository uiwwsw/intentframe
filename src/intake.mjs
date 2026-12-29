import { suggest } from './refine.mjs'
const section = /^```intentframe-review\r?\n([^\n]+)\r?\n```[ \t]*\r?$/m
const eligible = (i) =>
  ['user', 'plan', 'scenario', 'acceptance'].includes(i.origin) && !i.manual

function decisions(text) {
  const raw = text?.match(section)?.[1]
  if (!raw) return []
  let data
  try {
    data = JSON.parse(raw)
  } catch {}
  if (
    !Array.isArray(data) ||
    data.some(
      (r) =>
        !r ||
        typeof r.key !== 'string' ||
        typeof r.statement !== 'string' ||
        typeof r.expected !== 'string' ||
        !['accept', 'reference'].includes(r.use),
    )
  )
    throw Error('정리된 요구사항 형식을 확인하세요.')
  return data
}
export function applyIntake(text, raw) {
  const saved = new Map(decisions(text).map((r) => [r.key, r]))
  return raw.map((i) => {
    if (!eligible(i)) return i
    const row = saved.get(i.id)
    if (!row) return i
    return {
      ...i,
      original: i.text,
      text: row.statement,
      expected: row.expected,
      use: row.use,
    }
  })
}
export function draftsFor(raw, items) {
  return items.flatMap((item, index) => {
    if (!eligible(item)) return []
    const original = raw[index].text
    const suggestion = suggest(original)
    return [
      {
        id: item.id,
        key: raw[index].id,
        source: item.source,
        original,
        ...suggestion,
        use: item.use || 'raw',
        statement: item.use ? item.text : suggestion.statement,
        expected: item.expected || '',
      },
    ]
  })
}
export function saveIntake(text, drafts, edits) {
  if (!Array.isArray(edits) || !edits.length)
    throw Error('정리할 항목을 골라 주세요.')
  const saved = new Map(decisions(text).map((r) => [r.key, r]))
  const available = new Map(drafts.map((d) => [d.key, d]))
  for (const edit of edits) {
    const d = available.get(edit?.key)
    if (!d) throw Error('원문이 변경됐습니다. 다시 확인하세요.')
    if (edit.use === 'raw') {
      saved.delete(d.key)
      continue
    }
    if (!['accept', 'reference'].includes(edit.use))
      throw Error('사용 방식을 선택하세요.')
    const clean = (s) => {
      if (typeof s !== 'string' || /[\r\n\0]/.test(s) || s.length > 1500)
        throw Error('1,500자 이내 한 줄로 작성하세요.')
      return s.trim()
    }
    const statement = clean(edit.statement)
    const expected = clean(edit.expected || '')
    if (!statement) throw Error('요구사항을 입력하세요.')
    if (
      edit.use === 'accept' &&
      d.kind === 'ambiguous' &&
      statement === d.original &&
      !expected
    )
      throw Error(d.question)
    saved.set(d.key, { key: d.key, use: edit.use, statement, expected })
  }
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = [...saved.values()].filter((r) => available.has(r.key))
  const block = lines.length
    ? ['```intentframe-review', JSON.stringify(lines), '```'].join(nl)
    : ''
  if (section.test(text)) return text.replace(section, () => block)
  return block ? text.trimEnd() + nl + nl + block + nl : text
}

export function markdown(nodes) {
  const rows = ['# 요구사항 검토 기록', '']
  const clean = (s) =>
    String(s || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/[\\`*_<>\[\]#|]/g, '\\$&')
  for (const n of nodes.filter((p) => p.qa)) {
    rows.push(
      '## ' + clean(n.fields.path[0]) + ' · ' + n.qa.key.slice(0, 10),
      '',
    )
    const features = new Map()
    for (const item of n.verification.items) {
      if (!item.group) continue
      if (!features.has(item.group)) features.set(item.group, [])
      features.get(item.group).push(item)
    }
    if (features.size) rows.push('### 상세 요구사항 · 자동 검사 통과 여부', '')
    for (const [title, items] of features) {
      rows.push('#### ' + clean(title), '')
      for (const item of items)
        rows.push(
          '- [' +
            (item.status === 'pass' && !item.stale ? 'x' : ' ') +
            '] ' +
            clean(item.text) +
            ' · ' +
            clean(item.expected) +
            ' (' +
            item.id +
            ')',
        )
      rows.push('')
    }
    for (const i of n.verification.items) {
      rows.push(
        '### ' + i.id + ' · v' + i.version,
        '',
        clean(i.text),
        '',
        '- 출처 · ' + clean(i.source),
        '- 원문 · ' + clean(i.original || i.text),
      )
      if (i.expected) rows.push('- 완료 조건 · ' + clean(i.expected))
      rows.push(
        '- 구현 · ' + i.implementation,
        '- 자동 검사 · ' + i.status + ' ' + clean(i.reason),
        '- 직접 확인 · ' + (i.confirmed ? '완료' : '대기'),
        '- 승인 · ' + (i.approved ? '완료' : '대기'),
        '',
      )
    }
    for (const d of n.drafts.filter((d) => d.use === 'reference'))
      rows.push('- 참고 · ' + clean(d.original))
  }
  return rows.join('\n')
}
