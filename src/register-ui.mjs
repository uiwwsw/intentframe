export function registerUI({ $, el, api, task, render, status, discard }) {
  let filter = '전체'
  const codes = {
    implemented: '구현됨',
    attempted: '구현 시도',
    missing: '미구현',
    partial: '일부 구현',
    unknown: '구현 미확인',
  }
  const states = {
    pass: '통과',
    fail: '실패',
    unknown: '미검증',
    review: '검토 필요',
    blocked: '검사 차단',
  }
  const when = (s) => new Date(s).toLocaleString('ko-KR')
  const button = (parent, title, run) => {
    const b = el('button', title, parent)
    b.onclick = () => task(run)
    return b
  }
  const stack = (parent) => {
    const box = el('div', '', parent)
    box.className = 'regActions'
    return box
  }
  const match = {
    전체: () => true,
    '남은 항목': (i) => !i.approved,
    미구현: (i) => i.implementation === 'missing',
    '일부 구현': (i) => i.implementation === 'partial',
    미검증: (i) => i.status === 'unknown' && !i.stale,
    실패: (i) => i.status === 'fail',
    재검증: (i) => i.stale,
    회귀: (i) => i.regression,
    '직접 확인': (i) => i.confirmed,
    '검토 필요': (i) => ['review', 'blocked'].includes(i.status),
    '자동 통과': (i) => i.status === 'pass',
    승인: (i) => i.approved,
  }
  async function showHistory(box, item) {
    const entries = await api('timeline', { item: item.id })
    box.replaceChildren()
    if (!entries.length) el('p', '아직 기록이 없습니다.', box)
    for (const r of entries) {
      const entry = el('article', '', box)
      el('small', when(r.at) + ' · ' + (r.version || '').slice(0, 9), entry)
      if (r.change)
        el(
          'p',
          (r.change.removed ? '삭제 · ' : 'v' + r.change.version + ' · ') +
            (r.change.previous ? r.change.previous + ' → ' : '') +
            r.change.text,
          entry,
        )
      if (r.message) el('p', r.message, entry)
      if (r.kind)
        el(
          'p',
          {
            approve: '승인',
            implementation: '구현 상태',
            confirm: '직접 확인',
          }[r.kind] +
            ' · ' +
            (typeof r.value === 'boolean'
              ? r.value
                ? '완료'
                : '취소'
              : codes[r.value]) +
            (r.note ? ' · ' + r.note : ''),
          entry,
        )
      if (!r.item) continue
      const proof = r.item
      if (proof.review) el('p', 'AI 검수 · ' + proof.review, entry)
      el('p', states[proof.status] + ' · ' + proof.reason, entry)
      for (const t of proof.results || [])
        el(
          'p',
          t.title +
            ' · ' +
            states[t.status] +
            (t.reason ? ' · ' + t.reason : ''),
          entry,
        )
      const buttons = stack(entry)
      const image = el('img', '', entry)
      image.hidden = true
      const shot = (label, digest) => {
        if (!digest) return
        button(buttons, label, async () => {
          const data = await api('evidence', { digest })
          image.src = 'data:image/png;base64,' + data.content
          image.alt = label
          image.hidden = false
        })
      }
      for (const s of proof.reviewImages || [])
        shot('AI 검수에 사용한 기능 캡처 · ' + (s.variant || '기본'), s.digest)
      for (const s of r.shots) {
        shot('결과 화면 ' + (s.variant || ''), s.actual)
        shot('디자인 비교', s.pair)
      }
      for (const t of proof.results || [])
        shot('기능 캡처 · ' + t.title, t.image)
    }
  }
  function intake(n, changed) {
    const panel = $('intake')
    panel.hidden = !n.qa
    if (!n.qa) return
    if (changed) panel.open = false
    const drafts = n.drafts
    const uncertain = drafts.filter((d) => d.use === 'raw' && d.question).length
    panel.querySelector('summary').textContent =
      '수정할 요구 문장 · ' +
      drafts.length +
      '건' +
      (uncertain ? '　확인할 문장 ' + uncertain + '건' : '')
    const wrap = $('drafts')
    wrap.replaceChildren()
    el(
      'p',
      '원문은 계속 보관합니다. 구현과 검증에 쓸 문장을 고르세요. 참고로 보관한 문장은 검사에서 제외합니다.',
      wrap,
    )
    const actions = stack(wrap)
    const list = el('div', '', wrap)
    list.className = 'draftList'
    const editors = []
    const types = {
      observation: '상태 설명',
      change: '변경 요청',
      scenario: '시나리오',
      ambiguous: '확인 필요',
      requirement: '요구사항',
    }
    const all = button(actions, '전체 선택', () => {
      const select = editors.some((e) => !e.check.checked)
      for (const e of editors) e.check.checked = select
      all.textContent = select ? '선택 해제' : '전체 선택'
    })
    const selected = () => {
      const rows = editors.filter((e) => e.check.checked)
      if (!rows.length) throw Error('정리할 문장을 선택하세요.')
      return rows
    }
    button(actions, '선택 문장 AI 제안', async () => {
      const rows = selected()
      if (rows.length > 20) throw Error('한 번에 20건까지 선택하세요.')
      if (
        !confirm(
          n.settings.agent +
            '에 명세와 연결된 자료를 전송합니다. 비용이 발생할 수 있습니다. 제안을 받을까요?',
        )
      )
        return
      status('요구사항 정리 제안을 기다리는 중…')
      const { proposals } = await api('propose', {
        execute: true,
        ids: rows.map((e) => e.d.id),
      })
      for (const suggestion of proposals) {
        const e = rows.find((e) => e.d.id === suggestion.id)
        e.statement.value = suggestion.statement
        e.expected.value = suggestion.expected
        e.needsReview = !!suggestion.question
        e.question.textContent =
          'AI 제안 · ' +
          (suggestion.question || '원문과 일치하는지 검토하세요.')
      }
      status(proposals.length + '건 제안 · 채택한 문장만 저장됩니다.')
    })
    button(actions, '선택 정리본 채택', () => {
      for (const e of selected()) {
        if (e.d.question || e.needsReview) continue
        e.use.value = 'accept'
      }
      status('질문이 남은 문장은 개별 검토 후 선택하세요.')
    })
    button(actions, '정리 내용 저장', async () => {
      const edits = editors
        .filter(
          (e) =>
            e.use.value !== e.d.use ||
            (e.use.value !== 'raw' &&
              (e.d.statement !== e.statement.value ||
                e.d.expected !== e.expected.value)),
        )
        .map((e) => ({
          key: e.d.key,
          use: e.use.value,
          statement: e.statement.value,
          expected: e.expected.value,
        }))
      if (!edits.length) throw Error('반영할 문장의 사용 방식을 선택하세요.')
      await render(await api('applyDrafts', { edits }))
      status('원문과 정리 내용을 저장했습니다. 변경된 항목을 검증하세요.')
    }).className = 'primary'
    for (const d of drafts) {
      const row = el('article', '', list)
      const meta = stack(row)
      const label = el('label', '', meta)
      const check = el('input', '', label)
      check.type = 'checkbox'
      el('small', types[d.kind] + ' · ' + d.id + ' · ' + d.source, label)
      const use = el('select', '', meta)
      use.setAttribute('aria-label', '사용 방식')
      for (const [code, name] of [
        ['raw', '원문 사용'],
        ['accept', '정리본 채택'],
        ['reference', '참고로 보관'],
      ])
        el('option', name, use).value = code
      use.value = d.use
      el('p', '원문 · ' + d.original, row)
      const question = el('strong', d.question, row)
      const field = (title, value, help) => {
        const label = el('label', title, row)
        const input = el('input', '', label)
        input.value = value
        input.placeholder = help
        input.maxLength = 1500
        input.oninput = () => {
          if (use.value === 'raw') use.value = 'accept'
        }
        return input
      }
      const statement = field(
        '정리본',
        d.statement,
        '대상과 동작을 적어 주세요',
      )
      const expected = field(
        '완료 조건',
        d.expected,
        '관찰할 결과 또는 저장 → 저장 완료',
      )
      editors.push({ d, check, question, statement, expected, use })
    }
  }
  return function draw(data, n, changed, all = false) {
    if (all) filter = '전체'
    intake(n, changed)
    const pages = data.nodes.filter((x) => x.qa)
    const items = pages.flatMap((x) => x.verification.items)
    const root = $('register'),
      box = $('requirementsProgress'),
      list = $('requirementsList')
    const ver = n.verification
    root.replaceChildren()
    const top = stack(root)
    const count = (fn) => items.filter(fn).length
    el('b', '프로젝트 요구사항 ' + items.length + '건', top)
    el(
      'small',
      '구현됨 ' +
        count((i) => i.implementation === 'implemented') +
        ' · 자동 통과 ' +
        count((i) => i.status === 'pass') +
        ' · 직접 확인 ' +
        count((i) => i.confirmed) +
        ' · 승인 ' +
        count((i) => i.approved),
      top,
    )
    button(top, 'Markdown 받기', async () => {
      const { text } = await api('exportReport')
      const link = document.createElement('a')
      link.download = 'intentframe-report.md'
      link.href = URL.createObjectURL(
        new Blob([text], { type: 'text/markdown' }),
      )
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 3000)
    })
    const menu = stack(root)
    const nav = el('div', '', root)
    const gaps = pages.reduce((sum, p) => sum + p.candidates.length, 0)
    if (gaps)
      button(top, '문서에 없는 후보 ' + gaps, async () => {
        if (!discard()) return
        const dest = n.candidates?.length
          ? n
          : pages.find((p) => p.candidates.length)
        await render(await api('state'), dest.id)
        box.open = true
        const panel = list.querySelector('.candidateList')
        if (panel) {
          panel.open = true
          panel.scrollIntoView({ block: 'nearest' })
        }
      })
    nav.className = 'destinations'
    function select(next) {
      filter = next
      nav.replaceChildren()
      for (const b of menu.children)
        b.setAttribute('aria-pressed', b.dataset.label === filter)
      for (const p of pages) {
        const matches = p.verification.items.filter(match[filter])
        if (!matches.length) continue
        const b = button(
          nav,
          p.fields.path[0] + ' · ' + matches.length,
          async () => {
            if (discard()) {
              await render(await api('state'), p.id)
              box.open = true
              box.scrollIntoView({ block: 'nearest' })
            }
          },
        )
        b.title = matches.map((i) => i.text).join('\n')
      }
      if (ver) {
        list.replaceChildren()
        build(ver.items.filter(match[filter]))
      }
    }
    for (const label of Object.keys(match)) {
      const total = count(match[label])
      if (!total && filter !== label && label !== '전체') continue
      const b = button(menu, label + ' ' + total, () => {
        select(label)
        box.open = true
      })
      b.dataset.label = label
    }
    box.hidden = !ver
    if (ver) {
      if (changed) box.open = n.qa.checks[1].pass && !n.qa.capture
      box.querySelector('summary').textContent =
        '요구사항 검증 ' +
        ver.percent +
        '% · ' +
        ver.passed +
        '/' +
        ver.total +
        '　승인 ' +
        ver.approved +
        '/' +
        ver.total
      $('verifyPage').disabled =
        !n.qa.checks[1].pass || data.flow.phase === 'running'
    }
    function build(rows) {
      const selected = new Set()
      const toolbar = stack(list)
      const size = el('b', '0건 선택', toolbar)
      const actions = []
      const refresh = () => {
        size.textContent = selected.size + '건 선택'
        for (const [b, mode] of actions)
          b.disabled =
            !selected.size ||
            data.flow.phase === 'running' ||
            (mode === 'verify' && !n.qa.checks[1].pass)
      }
      for (const [mode, label] of [
        ['verify', '선택 검증'],
        ['implement', '선택 구현'],
        ['fix', '수정 후 검증'],
      ]) {
        const action = button(toolbar, label, async () => {
          if (
            mode !== 'verify' &&
            !confirm(
              n.settings.agent +
                '에 페이지 자료와 현재 코드를 보내 선택한 ' +
                selected.size +
                '건을 작업합니다. 비용이 발생할 수 있습니다. 계속할까요?',
            )
          )
            return
          status(label + ' 중…')
          await render(
            await api('selection', { mode, ids: [...selected], execute: true }),
          )
          status(label + ' 결과를 기록했습니다.')
        })
        if (mode === 'verify') action.className = 'primary'
        actions.push([action, mode])
      }
      refresh()
      const scroll = el('div', '', list)
      scroll.className = 'regScroll'
      if (!rows.length) el('p', '이 페이지에 해당하는 항목이 없습니다.', scroll)
      const sections = new Map()
      for (const item of rows) {
        if (item.group && !sections.has(item.group)) {
          const section = el('section', '', scroll)
          el('h3', item.group, section)
          sections.set(item.group, section)
        }
        const row = el('div', '', sections.get(item.group) || scroll)
        row.dataset.item = item.id
        row.className = 'reqItem outcome-' + item.status
        const label = el('label', '', row)
        const check = el('input', '', label)
        check.type = 'checkbox'
        check.onchange = () => {
          if (check.checked) selected.add(item.id)
          else selected.delete(item.id)
          refresh()
        }
        el('b', item.text, label)
        if (item.group) el('small', '완료 조건 · ' + item.expected, row)
        el(
          'span',
          [
            codes[item.implementation],
            item.stale ? '재검증 필요' : states[item.status],
            item.regression ? '회귀' : '',
            item.confirmed ? '직접 확인됨' : '',
            item.approved ? '승인됨' : '',
          ]
            .filter(Boolean)
            .join(' · '),
          row,
        )
        if (item.reason) el('p', item.reason, row)
        if (item.stale && item.last)
          el(
            'p',
            '이전 검사 · ' +
              states[item.last.status] +
              ' · ' +
              when(item.last.at),
            row,
          )
        const detail = el('details', '', row)
        el(
          'summary',
          item.id + ' · v' + item.version + ' · 근거와 검수',
          detail,
        )
        el(
          'p',
          '출처 ' + item.source + ' · 관련 파일 ' + n.fields.owns.join(', '),
          detail,
        )
        if (item.original) el('p', '원문 · ' + item.original, detail)
        if (item.expected) el('p', '완료 조건 · ' + item.expected, detail)
        if (item.previous) el('p', '이전 요구사항 · ' + item.previous, detail)
        for (const c of item.criteria || []) el('p', c.title, detail)
        if (item.runs) {
          el(
            'p',
            item.runs
              .map(
                (run, index) =>
                  index + 1 + '차 ' + states[run.status] + ' · ' + run.reason,
              )
              .join(' / '),
            detail,
          )
        }
        for (const t of item.results || [])
          el(
            'p',
            t.title +
              ' · ' +
              states[t.status] +
              (t.reason ? ' · ' + t.reason : ''),
            detail,
          )
        if (item.review) el('p', '검수 의견 · ' + item.review, detail)
        const note = el('input', '', detail)
        note.placeholder = '직접 확인한 동작과 결과를 적어 주세요'
        note.setAttribute('aria-label', '검수 근거')
        note.maxLength = 1000
        const change = async (kind, value) => {
          await render(
            await api('decision', {
              kind,
              value,
              item: item.id,
              token: item.token,
              note: note.value,
            }),
          )
          status('검수 기록을 저장했습니다.')
        }
        const tools = stack(detail)
        const select = el('select', '', tools)
        select.setAttribute('aria-label', '구현 상태')
        for (const key of Object.keys(codes)) {
          const opt = el('option', codes[key], select)
          opt.value = key
          opt.disabled = key === 'attempted'
        }
        select.value = item.implementation
        button(tools, '상태 저장', () => change('implementation', select.value))
        button(tools, item.confirmed ? '직접 확인 취소' : '직접 확인', () =>
          change('confirm', !item.confirmed),
        ).disabled = !n.qa.checks[1].pass
        button(tools, item.approved ? '승인 취소' : '최종 승인', () =>
          change('approve', !item.approved),
        ).disabled = !item.approved && !item.eligible
        const archive = el('div', '', detail)
        button(tools, '변경 이력과 캡처', () => showHistory(archive, item))
      }
      if (n.candidates.length) {
        const gaps = el('details', '', list)
        gaps.className = 'candidateList'
        el(
          'summary',
          '문서에 없는 기능 후보 ' + n.candidates.length + '건',
          gaps,
        )
        el(
          'p',
          '소스에서 찾은 정적 문구입니다. 동작을 확인한 뒤 요구사항으로 등록하세요.',
          gaps,
        )
        for (const c of n.candidates) {
          const group = stack(gaps)
          el('small', c.file + ' · ' + c.line + '행', group)
          const input = el('input', '', group)
          input.value = c.label
          input.setAttribute('aria-label', '등록할 요구사항')
          const save = async (ignore) =>
            render(
              await api('candidate', {
                candidate: c.id,
                text: input.value,
                ignore,
              }),
            )
          button(group, '등록', () => save(false))
          button(group, '제외', () => save(true))
        }
      }
      if (ver.reason) el('small', ver.reason, list)
    }
    select(filter)
  }
}

export const registerStyle = `
#drafts{padding:0 16px 14px;overflow-wrap:anywhere}
#drafts p{margin:6px 0;color:#435471}
#drafts label{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
#drafts input:not([type=checkbox]){min-width:0;flex:1;padding:8px 10px;margin:4px 0}
#drafts strong{font-size:13px;color:#974810}
.draftList{max-height:50vh;overflow:auto}
.draftList article{border-top:1px solid var(--line);padding:12px 0;margin:10px 0 0}
#register,#requirementsProgress{border:1px solid var(--line);border-radius:12px;padding:12px 16px;background:white;margin:10px 0;overflow-wrap:anywhere}
.regActions,.destinations{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.regActions+.regActions,.destinations{margin-top:7px}
.regActions button,.destinations button,#requirementsProgress button,#requirementsProgress select{font-size:13px;margin:0;padding:6px 10px;min-height:32px}
.regActions button[aria-pressed=true]{color:#254ab9;background:#eaf0ff;border-color:#9eb1ee}
.destinations{max-height:85px;overflow:auto}
.destinations button{color:#52617c;border:0;background:#f5f7fb}
.regScroll{max-height:38vh;overflow:auto;overscroll-behavior:contain}
.reqItem{border-bottom:1px solid var(--line);padding:12px 0}
.reqItem label{display:inline-flex;align-items:baseline;gap:7px;cursor:pointer;margin-right:10px}
.reqItem span{color:#825108;font-size:13px}
.reqItem.outcome-pass span{color:#07654a}.reqItem.outcome-fail span{color:#b12832}
#requirementsProgress summary{cursor:pointer;font-weight:600}
#requirementsList{margin:12px 0}
#requirementsList details{border:none;border-radius:0;margin:0}
#requirementsList details[open]{padding-bottom:6px}
#requirementsProgress>summary{padding:4px 0}
#requirementsList summary{padding:3px 0;color:#52617c;font-size:13px;margin:6px 0}
#requirementsList p{margin:6px 0;font-size:13px;color:#51607a}
#requirementsList input:not([type=checkbox]){padding:8px;width:100%;max-width:480px;margin-bottom:6px}
#requirementsList img{max-width:100%;height:auto}#requirementsList article{padding:10px;background:#f4f6fa;margin:6px 0}
#requirementsList input[type=checkbox]{width:16px;height:16px;margin:0;vertical-align:middle}
`
