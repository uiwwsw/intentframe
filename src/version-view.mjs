// Serialized with the Studio client. History never replaces the active page.
export function drawVersionHistory({ body, versions, el, diffVersions }) {
  if (!versions.length) return el('p', '저장된 요구사항이 없습니다.', body)
  body.classList.add('vhHistory')
  const latest = versions.at(-1),
    built = versions.findLast((v) => v.implemented)
  el(
    'small',
    '최신 v' +
      latest.number +
      ' · ' +
      (built ? '최근 구현 v' + built.number : '구현 기록 없음'),
    body,
  ).className = 'vhBadge'
  const controls = el('div', '', body)
  controls.className = 'vhControls'
  const select = (label) => {
    const parent = el('label', label, controls)
    const field = el('select', '', parent)
    field.setAttribute('aria-label', label)
    return field
  }
  const baseline = select('비교 기준'),
    target = select('볼 버전')
  const option = (field, v) =>
    (el('option', v ? 'v' + v.number : '처음부터', field).value = String(
      v?.number || 0,
    ))
  for (const v of [...versions].reverse()) option(target, v)
  const result = el('div', '', body)
  result.setAttribute('aria-live', 'polite')
  const block = (label, open = false) => {
    const d = el('details', '', result)
    el('summary', label, d)
    d.open = open
    return d
  }
  const renderTree = (items, parent) => {
    if (!items.length) return
    const list = el('ul', '', parent)
    for (const item of items) {
      const v = versions.find((v) => v.number === Number(target.value))
      const version = v?.featureVersions?.[item.id]
      const row = el('li', item.text + (version ? ' · v' + version : ''), list)
      if (item.expected) el('small', item.expected, row)
      renderTree(item.children, row)
    }
  }
  function render() {
    result.replaceChildren()
    const v = versions.find((v) => v.number === Number(target.value))
    const base = versions.find((x) => x.number === Number(baseline.value))
    el('small', new Date(v.at).toLocaleString('ko-KR') + ' · 읽기 전용', result)
    el('p', v.request, result).className = 'vhRequest'
    const changes = diffVersions(base?.items, v.items)
    const label = { add: '추가', remove: '삭제', edit: '수정', move: '이동' }
    const counts = Object.keys(label).flatMap((kind) => {
      const count = changes.filter((c) => c.kind === kind).length
      return count ? [label[kind] + ' ' + count] : []
    })
    if (counts.length)
      el('small', counts.join(' · '), result).className = 'vhBadge'
    const changesBox = block(
      (base ? 'v' + base.number + ' → ' : '') + 'v' + v.number + ' 변경 내역',
      !!base && changes.length <= 8,
    )
    const field = (x, move) =>
      [...x.path, x.text].join(' › ') +
      (move
        ? ' (' + (x.index + 1) + '번째)'
        : x.expected
          ? ' · ' + x.expected
          : '')
    for (const c of changes) {
      const line = el('div', '', changesBox)
      line.className = 'vhChange vh-' + c.kind
      el('b', label[c.kind], line)
      if (c.before) el('div', field(c.before, c.kind === 'move'), line)
      if (c.after)
        el(
          'div',
          (c.before ? '→ ' : '') + field(c.after, c.kind === 'move'),
          line,
        )
    }
    if (!changes.length) el('p', '트리 항목은 동일합니다.', changesBox)
    if (base && base.title !== v.title)
      el('p', base.title + ' → ' + v.title, changesBox)
    if (base && base.original !== v.original)
      el(
        'p',
        '원문 변경\n' +
          (base.original || '없음') +
          '\n→ ' +
          (v.original || '없음'),
        changesBox,
      )
    const describeFiles = (x) =>
      x.files
        .map((f) => f.name + (f.digest ? ' · ' + f.digest.slice(0, 8) : ''))
        .join(', ') || '없음'
    if (base && JSON.stringify(base.files) !== JSON.stringify(v.files))
      el(
        'p',
        '첨부 변경\n' + describeFiles(base) + '\n→ ' + describeFiles(v),
        changesBox,
      )
    const tree = block('v' + v.number + ' 전체 트리', true)
    renderTree(v.items, tree)
    const sources = block('당시 원문과 첨부')
    el('p', v.original || '텍스트 없음', sources)
    for (const a of v.attachments) el('p', a, sources)
    const raw = el('details', '', sources)
    el('summary', '저장한 Markdown', raw)
    el('pre', v.markdown, raw)
    const qa = block('구현 및 검증 기록 · ' + v.runs.length + '회')
    el(
      'p',
      (v.implemented ? '구현 반영' : v.build ? '일부 구현' : '구현 기록 없음') +
        (v.build ? ' · ' + v.build.slice(0, 8) : '') +
        '\n' +
        v.verification,
      qa,
    )
    if (v.tests?.length) {
      const t = block('추가 테스트 · ' + v.tests.length + '개')
      for (const c of v.tests) {
        const entry = el('details', '', t)
        const label =
          { pass: '통과', fail: '실패', blocked: '실행 불가', stale: '재검사' }[
            c.status
          ] || '대기'
        el('summary', label + ' · ' + c.title, entry)
        el(
          'small',
          '기능 v' +
            (c.itemVersion || 1) +
            ' · ' +
            new Date(c.at).toLocaleString('ko-KR'),
          entry,
        )
        el('pre', JSON.stringify(c.steps, null, 2), entry)
      }
    }
    for (const run of v.runs) {
      const entry = el('details', '', qa)
      el(
        'summary',
        new Date(run.at).toLocaleString('ko-KR') +
          ' · ' +
          (run.version?.slice(0, 8) || '검증'),
        entry,
      )
      for (const item of run.items) {
        const state = {
          pass: '통과',
          fail: '실패',
          blocked: '차단',
          review: '확인 필요',
        }
        el('p', (state[item.status] || '미검증') + ' · ' + item.text, entry)
        if (item.reason) el('small', item.reason, entry)
      }
    }
  }
  function pick() {
    baseline.replaceChildren()
    for (const v of [...versions].reverse())
      if (v.number < Number(target.value)) option(baseline, v)
    option(baseline, null)
    baseline.disabled = baseline.options.length === 1
    render()
  }
  target.onchange = pick
  baseline.onchange = render
  pick()
}
