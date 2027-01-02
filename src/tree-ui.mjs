// Serialized with the Studio client. No access to the application's iframe.
export function mountTree({
  $,
  el,
  api,
  task,
  requirementTree,
  filterTree,
  drawVersionHistory,
  diffVersions,
  edit,
  editItem,
  toggleMode,
  requestChange,
  preview,
  getQa,
  selectQa,
  runCase,
}) {
  const rail = $('reqRail'),
    detail = $('reqDetail')
  const labels = {
    pass: '검증 통과',
    review: '확인 필요',
    fail: '검사 실패',
    unknown: '미검증',
    blocked: '검사 차단',
  }
  const marks = { pass: '✓', review: '–', fail: '!', unknown: '' }
  const collapsed = new Set()
  const filter = { label: '', sort: false, query: '', status: '' }
  const filterCollapsed = new Set()
  const normalizeStatus = (i) =>
    i.stale || i.status === 'blocked'
      ? 'review'
      : Object.hasOwn(marks, i.status) ? i.status : 'unknown'
  let pageId,
    active,
    originals = false,
    comparing = false
  const button = (parent, text, action) => {
    const b = el('button', text, parent)
    b.type = 'button'
    b.onclick = action
    return b
  }
  function mark(parent, state) {
    const icon = el('span', marks[state], parent)
    icon.className = 'reqMark req-' + state
    icon.title = labels[state]
    icon.setAttribute('aria-label', labels[state])
    return icon
  }
  function attachments(parent, page, running) {
    for (const ref of page.resources) {
      if (ref.file) {
        const name = ref.file
          .split('/')
          .pop()
          .replace(/^[a-f0-9]{8}-/, '')
        const file = button(parent, name, () =>
          task(async () => {
            const r = await api('source', { file: ref.file })
            preview(name, r.type, r.content)
          }),
        )
        file.className = 'reqFile'
        file.disabled = running
      } else if (ref.url) el('p', ref.url, parent)
    }
  }
  function draw(page, scene, advanced, running) {
    if (pageId !== page.id) {
      active = null
      originals = false
      comparing = false
      pageId = page.id
      filterCollapsed.clear()
      Object.assign(filter, { label: '', query: '', sort: false, status: '' })
    }
    const qa = getQa()
    const isQaMode = !!qa
    if (isQaMode) {
      active = null
      originals = false
      comparing = false
    }
    rail.hidden =
      !page.qa ||
      (!page.outline && (!page.implemented || !!page.outlineDraft) && !advanced)
    detail.hidden = true
    detail.replaceChildren()
    if (!page.qa) return
    const scroll = $('reqBody')?.scrollTop || 0
    rail.replaceChildren()
    const redraw = () => draw(page, scene, advanced, running)
    const header = el('div', '', rail)
    header.className = 'reqHead'
    el('b', '요구사항', header)
    const toggle = el('div', '', header)
    for (const [label, raw] of [
      ['트리', false],
      ['원문', true],
    ]) {
      const tab = button(toggle, label, () => {
        comparing = false
        originals = raw
        active = null
        redraw()
      })
      tab.setAttribute('aria-pressed', String(!comparing && originals === raw))
    }
    const log = button(toggle, '변경 이력', () => {
      active = null
      comparing = true
      redraw()
    })
    log.setAttribute('aria-pressed', String(comparing))
    log.disabled = running
    toggle.hidden = isQaMode
    const editable = (item) =>
      item &&
      !page.outlineDraft &&
      (['outline', 'detail'].includes(item.origin) ||
        page.drafts?.some((d) => d.id === item.id))
    const selected = page.verification.items.find((i) => i.id === active)
    if (!isQaMode) {
      const editButton = button(header, '편집', () =>
        !originals && editable(selected) ? editItem(selected) : edit(originals),
      )
      editButton.title =
        !originals && editable(selected)
          ? '선택한 요구사항 수정'
          : '전체 구조 편집'
      editButton.disabled = running
      editButton.id = 'editTree'
      editButton.hidden = comparing || !!page.outlineDraft
    }
    const body = el('div', '', rail)
    body.id = 'reqBody'
    if (comparing) {
      if (running) {
        el('small', '실행이 끝나면 이력을 볼 수 있습니다.', body)
        return
      }
      body.setAttribute('aria-busy', 'true')
      api('versions')
        .then((versions) => {
          if (body.isConnected)
            drawVersionHistory({ body, versions, el, diffVersions })
        })
        .catch((e) => el('p', e.message, body))
        .finally(() => body.removeAttribute('aria-busy'))
      return
    }
    if (originals) {
      const sources = page.sources.filter(
        (i) => !['plan', 'image', 'design'].includes(i.origin),
      )
      for (const source of sources) el('p', source.text, body)
      attachments(body, page, running)
      if (!body.childElementCount) el('p', '아직 등록된 원문이 없습니다.', body)
      return
    }
    if (page.requirementVersion) {
      const badge = el(
        'small',
        '요구사항 v' +
          page.requirementVersion +
          (page.implemented ? ' · 구현 반영' : ' · 구현 확인 필요'),
        body,
      )
      badge.className = 'vhBadge'
    }
    const items =
      page.outline && !advanced
        ? page.verification.items.filter((i) => i.origin === 'outline')
        : page.verification.items

    const reqCounts = { pass: 0, review: 0, fail: 0, unknown: 0 }
    for (const item of items) reqCounts[normalizeStatus(item)]++
    let roots = requirementTree({
      ...page,
      verification: { ...page.verification, items },
    })
    const filtering =
      page.outline && (filter.query.trim() || filter.label || filter.status)
    const folds = filtering ? filterCollapsed : collapsed
    if (page.outline) {
      const bar = el('section', '', body)
      bar.className = 'treeFilters'
      const search = el('input', '', bar)
      search.type = 'search'
      search.value = filter.query
      search.placeholder = '요구사항 검색'
      search.setAttribute('aria-label', search.placeholder)
      const find = () => {
        const pos = search.selectionStart
        filter.query = search.value
        filterCollapsed.clear()
        redraw()
        const next = rail.querySelector('.treeFilters input')
        next.focus()
        next.setSelectionRange(pos, pos)
      }
      search.oninput = (e) => {
        if (!e.isComposing) find()
      }
      search.oncompositionend = find
      const sort = button(bar, filter.sort ? '라벨순' : '기본순', () => {
        filter.sort = !filter.sort
        redraw()
        rail.querySelector('.treeFilters button[aria-pressed]')?.focus()
      })
      sort.title = '같은 단계에서 기본순과 라벨순 전환'
      sort.setAttribute('aria-pressed', String(filter.sort))
      const select = el('select', '', bar)
      select.setAttribute('aria-label', '라벨 필터')
      for (const value of ['', '기획', '디자인', '개발', '미분류'])
        el('option', value || '모든 라벨', select).value = value
      select.value = filter.label
      select.onchange = () => {
        filter.label = select.value
        filterCollapsed.clear()
        redraw()
        rail.querySelector('.treeFilters select:first-of-type')?.focus()
      }
      const statusSelect = el('select', '', bar)
      statusSelect.setAttribute('aria-label', '검증 상태 필터')
      el('option', '모든 상태 (' + items.length + ')', statusSelect).value = ''
      for (const [key, count] of Object.entries(reqCounts))
        el('option', labels[key] + ' (' + count + ')', statusSelect).value = key
      statusSelect.value = filter.status
      statusSelect.onchange = () => {
        filter.status = statusSelect.value
        filterCollapsed.clear()
        redraw()
        rail.querySelector('.treeFilters select:last-of-type')?.focus()
      }
      const adapt = (row) => ({
        ...row,
        labels: row.item.labels,
        statement: row.item.text,
        expected: row.item.expected,
        status: normalizeStatus(row.item),
        children: (row.children || []).map(adapt),
      })
      let directMatches = 0
      roots = filterTree(roots.map(adapt), {
        ...filter,
        onMatch: () => {
          directMatches++
        },
      })
      if (filtering) {
        const message = directMatches
          ? directMatches + '개 일치'
          : '일치하는 요구사항이 없습니다.'
        const statusEl = el('div', message, bar)
        statusEl.setAttribute('role', 'status')
        statusEl.className = 'filterStatus'
        button(bar, '초기화', () => {
          Object.assign(filter, { query: '', label: '', status: '' })
          filterCollapsed.clear()
          redraw()
          rail.querySelector('.treeFilters input')?.focus()
        })
      }
    }
    const counts = el('div', '', body)
    counts.className = 'reqCounts'
    for (const [key, count] of Object.entries(reqCounts)) {
      if (!count) continue
      const badge = el('span', '', counts)
      mark(badge, key)
      el('span', labels[key] + ' ' + count, badge)
    }
    const group = (name, list) => {
      if (!list.length) return
      const section = el('div', '', body)
      const title = button(section, '', () => {})
      title.className = 'reqCategory'
      el('span', name, title)
      el(
        'small',
        list.reduce((s, i) => s + i.passed, 0) +
          '/' +
          list.reduce((s, i) => s + i.total, 0),
        title,
      )
      const content = el('div', '', section)
      disclose(title, content, page.id + '|' + name, name)
      for (const row of list) branch(row, content)
    }
    function disclose(btn, box, key, label) {
      const update = () => {
        box.hidden = folds.has(key)
        btn.setAttribute('aria-expanded', String(!box.hidden))
        btn.setAttribute(
          'aria-label',
          label + (box.hidden ? ' 펼치기' : ' 접기'),
        )
      }
      btn.onclick = () => {
        if (box.hidden) folds.delete(key)
        else folds.add(key)
        update()
      }
      update()
    }
    function branch(row, parent) {
      const { item, children, state, total, passed } = row
      const line = el('div', '', parent)
      line.className = 'reqLine'
      const expander = children.length
        ? button(line, '', () => {})
        : el('span', '', line)
      expander.className = 'reqExpand'
      const select = button(line, '', () => {
        if (item.origin === 'outline' && !$('qa').hidden && !running) {
          selectQa(item)
        } else {
          active = active === item.id ? null : item.id
          redraw()
          if (active) {
            detail.scrollIntoView({ block: 'nearest' })
            $('reqClose').focus({ preventScroll: true })
          }
        }
      })
      select.dataset.requirement = item.id
      select.className = 'reqSelect'
      const isActive = isQaMode ? qa.item === item.id : active === item.id
      select.setAttribute('aria-pressed', String(isActive))
      if (item.origin === 'outline') {
        const done =
          !item.stale &&
          (item.approved || item.implementation === 'implemented')
        const tick = el('span', done ? '✓' : '', select)
        tick.className = 'doneMark' + (done ? ' done' : '')
        tick.setAttribute('aria-label', done ? '완료' : '미완료')
      } else mark(select, state)
      const title = el('span', item.text, select)
      title.className = 'reqText'
      if (item.labels?.length) el('small', ' ' + item.labels.join(' · '), title)
      if (item.reviewRequested) el('small', ' · 검수 필요', title)
      select.title = item.text + ' · ' + labels[state]
      if (children.length) {
        el('small', passed + '/' + total, select)
        const sub = el('div', '', parent)
        sub.className = 'reqChildren'
        disclose(expander, sub, page.id + '|' + item.id, item.text)
        for (const c of children) branch(c, sub)
      }
      if (!isQaMode && active === item.id) showDetail(item)
    }
    function showDetail(item) {
      detail.hidden = false
      const heading = el('div', '', detail)
      heading.className = 'reqHead'
      const status = item.stale
        ? 'review'
        : item.status === 'blocked'
          ? 'review'
          : item.status
      mark(heading, status)
      el('b', item.text, heading)
      const close = button(heading, '닫기', () => {
        active = null
        redraw()
        Array.from(rail.querySelectorAll('.reqSelect'))
          .find((b) => b.dataset.requirement === item.id)
          ?.focus()
      })
      close.id = 'reqClose'
      el(
        'small',
        (item.stale ? '재검증 필요' : labels[item.status]) +
          ' · v' +
          item.version +
          (item.carried ? ' · 이전 검사 유지' : ''),
        detail,
      )
      if (item.expected) el('p', item.expected, detail)
      if (item.reason && !item.stale)
        el('p', advanced ? item.reason : item.reason.split(' · [')[0], detail)
      const sources = el('details', '', detail)
      el('summary', '요청 원문과 근거', sources)
      const linked = page.sources.filter(
        (s) =>
          item.id === s.id ||
          item.parent === s.id ||
          (item.origin === 'outline' && page.outline?.sources.includes(s.id)),
      )
      if (item.original) el('p', item.original, sources)
      for (const s of linked) el('p', s.text, sources)
      if (!linked.length && !item.original) el('p', item.source, sources)
      if (item.review) el('p', item.review, sources)
      const actions = el('div', '', detail)
      actions.className = 'row'
      const view = scene.pages
        .find((p) => p.id === page.id)
        ?.views.find((v) => v.record)
      const anchor = view?.items.find((i) => i.id === item.id)
      const target = view?.elements.find((e) => e.key === anchor?.element)
      const showImage = async (digest, title) => {
        const src = digest
          ? 'data:image/png;base64,' +
            (await api('evidence', { digest })).content
          : (await api('picture', { variant: view.variant })).url
        if (!heading.isConnected) return
        detail.querySelector('.reqShot')?.remove()
        const box = el('div', '', detail)
        box.className = 'reqShot'
        const image = el('img', '', box)
        image.alt = title
        image.src = src
        if (!digest && target && view.measured) {
          const rect = el('span', '', box)
          rect.title =
            (anchor.manual ? '지정 위치' : '자동 추정') + ' · ' + target.label
          Object.assign(rect.style, {
            left: target.x * 100 + '%',
            top: target.y * 100 + '%',
            width: target.w * 100 + '%',
            height: target.h * 100 + '%',
          })
        }
      }
      if (view && !running) {
        const label =
          target && view.measured
            ? anchor.manual
              ? '화면 위치'
              : '화면 위치 · 추정'
            : '페이지 캡처'
        button(actions, label, () => task(() => showImage(null, label)))
        if (target && view.measured) task(() => showImage(null, label))
      }
      const tests = item.results?.filter((r) => r.image) || []
      for (const [index, test] of tests.entries()) {
        const b = button(actions, '기능 캡처 ' + (index + 1), () =>
          task(() => showImage(test.image, test.title)),
        )
        b.title = test.title
        b.disabled = running
      }
      if (editable(item)) {
        const change = button(actions, '요구사항 수정', () => editItem(item))
        change.className = 'primary'
        change.id = 'editRequirement'
        change.disabled = running
      }
      button(actions, '수정 요청', () => requestChange(item)).disabled = running
      button(actions, advanced ? '기본 모드' : '고급 모드', toggleMode)
      if (advanced) {
        const program = el('details', '', detail)
        el('summary', '테스트 코드 · ' + item.tests.length + '개', program)
        for (const t of item.tests) {
          el('p', t.title, program)
          el(
            'pre',
            t.steps.map((step) => JSON.stringify(step)).join('\n'),
            program,
          )
        }
        if (!item.tests.length)
          el('p', '이 항목에 저장된 실행 단계가 없습니다.', program)
        for (const [i, run] of (item.runs || []).entries())
          el('p', i + 1 + '차 · ' + run.reason, program)
      }
    }
    const system = ['policy', 'delivery', 'missingDesign']
    const materials = ['plan', 'image', 'design']
    group(
      '기능',
      roots.filter(
        (r) =>
          !system.includes(r.item.origin) && !materials.includes(r.item.origin),
      ),
    )
    group(
      '첨부 자료',
      roots.filter((r) => materials.includes(r.item.origin)),
    )
    group(
      '기본 검사',
      roots.filter((r) => system.includes(r.item.origin)),
    )
    if (!roots.some((r) => !system.includes(r.item.origin)) && !filtering)
      el('p', '요청을 저장하면 여기에 표시됩니다.', body)
    body.scrollTop = scroll
  }
  return draw
}
