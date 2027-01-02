// Serialized with the Studio client and shared with the static demo.
export function mountMap(root, { zoomAt, fit, mapInput, save, picture, act }) {
  const add = (to, tag, cls, label) => {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (label != null) e.textContent = label
    to.append(e)
    return e
  }
  const draw = (parent, tag, attrs, label) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs))
      el.setAttribute(key, String(value))
    if (label != null) el.textContent = label
    parent.append(el)
    return el
  }
  const button = (parent, label, click, cls) => {
    const b = add(parent, 'button', cls, label)
    b.type = 'button'
    b.onclick = click
    return b
  }
  const choose = (parent, name, options, value, change) => {
    const s = add(parent, 'select')
    s.setAttribute('aria-label', name)
    for (const [key, label] of options) s.add(new Option(label, key))
    s.value = value
    s.onchange = () => change(s.value)
    return s
  }
  root.classList.add('ifmap')
  const bar = add(root, 'div', 'im-bar')
  add(bar, 'b', '', '서비스 지도')
  const modes = add(bar, 'div', 'im-row')
  const filters = add(bar, 'div', 'im-row')
  const board = add(root, 'div', 'im-board')
  const stage = add(board, 'div', 'im-stage')
  const svg = draw(stage, 'svg', {
    tabindex: 0,
    role: 'group',
    'aria-label': '화면 지도 · 방향키로 이동, 더하기와 빼기로 확대 축소',
  })
  const tools = add(stage, 'div', 'im-tools')
  const panel = add(board, 'div', 'im-panel')
  const note = add(root, 'div', 'im-note')
  note.setAttribute('role', 'status')
  const tips = '빈 곳을 끌어 이동 · 제목을 끌어 배치 · 두 번 눌러 확대'
  const drafts = new Map()
  const notify = (s) => {
    note.textContent = s || tips
  }
  notify()
  const colors = { pass: '#10805f', fail: '#c64030', unknown: '#8a621a' }
  const label = (i) =>
    i.stale
      ? '재검증'
      : i.regression
        ? '회귀'
        : {
            pass: '통과',
            fail: '실패',
            missing: '미구현',
            unknown: '미검증',
            blocked: '검사 차단',
            review: '검토 필요',
            stale: '재검증',
          }[i.status] || '미검증'
  const tone = (i) => (!i || i.stale ? 'unknown' : i.status)
  const color = (i) => colors[tone(i)] || colors.unknown
  const clip = (s, len) =>
    s.length > len ? s.slice(0, Math.max(1, len - 1)) + '…' : s
  const caption = (e, i) => e.label || e.tag + ' ' + (i + 1)
  const W = 340,
    H = 332,
    gap = 76
  const center = () => ({ x: svg.clientWidth / 2, y: svg.clientHeight / 2 })
  let scene,
    pages = [],
    active,
    element,
    filter = '전체',
    mode = '와이어',
    image,
    loading = 0
  let camera = { x: 0, y: 0, k: 1 },
    auto = true,
    saving = false
  const variants = new Map()
  const view = (p) =>
    p.views.find((v) => v.variant === variants.get(p.id)) || p.views[0]
  const current = () => pages.find((p) => p.id === active) || pages[0]
  const visible = (i) =>
    filter === '전체' ||
    (filter === '실패'
      ? i.status === 'fail' || i.regression
      : filter === '미검증'
        ? i.status !== 'pass' && i.status !== 'fail'
        : !i.approved)
  function fitAll() {
    auto = true
    if (!svg.clientWidth) return
    camera = fit(
      pages.map((p) => ({ ...p.pos, w: W, h: H })),
      svg.clientWidth,
      svg.clientHeight,
    )
    paint()
  }
  function transform(next) {
    auto = false
    const level = (k) => (k < 0.62 ? 0 : k < 1.16 ? 1 : 2)
    const redraw = level(camera.k) !== level(next.k)
    camera = next
    if (redraw || !svg.firstChild) paint()
    else {
      svg.firstChild.setAttribute(
        'transform',
        'translate(' + camera.x + ' ' + camera.y + ') scale(' + camera.k + ')',
      )
      scale.textContent = Math.round(camera.k * 100) + '%'
    }
  }
  function focus(id) {
    const p = pages.find((p) => p.id === id)
    if (!p) return
    if (active !== id) select(id)
    const k = Math.max(
      0.62,
      Math.min(1.25, (svg.clientWidth - 28) / W, (svg.clientHeight - 14) / H),
    )
    transform({
      x: center().x - (p.pos.x + W / 2) * k,
      y: center().y - (p.pos.y + H / 2) * k,
      k,
    })
  }
  function zoom(delta) {
    transform(zoomAt(camera, center(), camera.k * delta))
  }
  button(tools, '−', () => zoom(1 / 1.3)).setAttribute(
    'aria-label',
    '지도 축소',
  )
  const scale = button(tools, '', fitAll)
  scale.title = '전체 맞춤'
  button(tools, '+', () => zoom(1.3)).setAttribute('aria-label', '지도 확대')
  button(tools, '전체', fitAll)
  button(tools, '선택', () => focus(active))
  if (save)
    button(tools, '자동 배치', () => persist({ op: 'arrange', page: active }))
  function select(id, key) {
    if (!id) return
    if (active !== id) {
      active = id
      resetLayer()
    }
    element = key
    refresh()
    if (key && camera.k < 0.62) focus(id)
  }
  function resetLayer() {
    mode = '와이어'
    image = null
    loading++
    notify()
  }
  async function layer(name) {
    resetLayer()
    if (name === '와이어') return refresh()
    const ticket = loading
    notify('이미지 불러오는 중…')
    try {
      const p = current(),
        url = await picture(p, view(p), name === '시안')
      if (ticket !== loading) return
      mode = name
      image = url
      notify(name + ' · ' + p.title + ' · 선택한 화면에 표시 중')
      refresh()
    } catch (e) {
      if (ticket === loading) notify(e.message)
    }
  }
  async function persist(change) {
    if (saving || !save) return
    saving = true
    const before = scene
    try {
      const next = await save({ ...change, key: scene.key })
      if (scene === before) {
        if (change.op === 'arrange') auto = true
        update(next, active)
      }
      notify(
        change.op === 'link'
          ? '요구사항 연결을 저장했습니다.'
          : '배치를 저장했습니다.',
      )
    } catch (e) {
      if (scene === before) update(before, active)
      notify(e.message)
    } finally {
      saving = false
    }
  }
  function edge(g, p, q, linked) {
    const sign = q.pos.x >= p.pos.x ? 1 : -1
    const x = p.pos.x + (sign > 0 ? W : 0),
      y = p.pos.y + H / 2
    const end = q.pos.x + (sign > 0 ? 0 : W),
      bottom = q.pos.y + H / 2
    const d = Math.max(40, Math.abs(end - x) / 2) * sign
    const stroke = linked ? '#006b55' : '#75877f'
    const line = draw(g, 'path', {
      d:
        'M' +
        x +
        ' ' +
        y +
        ' C' +
        [x + d, y, end - d, bottom, end, bottom].join(' '),
      fill: 'none',
      stroke,
      'stroke-width': 2,
      'stroke-dasharray': linked ? 'none' : '6 6',
    })
    draw(
      line,
      'title',
      {},
      p.title + (linked ? ' → ' : ' 의존 대상 ') + q.title,
    )
    if (linked)
      draw(g, 'path', {
        d: 'M' + end + ' ' + bottom + ' l' + -10 * sign + ' -6 v12 Z',
        fill: stroke,
      })
  }
  const rect = (g, x, y, width, height, fill, stroke = 'none', rx = 6) =>
    draw(g, 'rect', { x, y, width, height, fill, stroke, rx })
  const text = (g, x, y, label, size = 13, fill = '#152e2a', weight = 550) =>
    draw(
      g,
      'text',
      { x, y, 'font-size': size, fill, 'font-weight': weight },
      label,
    )
  function frame(world, p) {
    const v = view(p),
      selected = p.id === active
    const items = v.items.filter(visible)
    const g = draw(world, 'g', {
      'data-page': p.id,
      transform: 'translate(' + p.pos.x + ' ' + p.pos.y + ')',
      opacity: !items.length && filter !== '전체' ? 0.44 : 1,
    })
    const small = camera.k < 0.62,
      detail = camera.k >= 1.16
    const accent = selected ? '#006b55' : '#75877f'
    rect(g, 2, 5, W, H, '#cedbd5')
    rect(g, 0, 0, W, H, 'white', accent, 12).setAttribute(
      'stroke-width',
      selected ? 2.5 : 1,
    )
    const header = draw(g, 'g', { 'data-handle': '' })
    rect(header, 1, 1, W - 2, 48, selected ? '#def4e9' : '#f4f7f5', 'none', 11)
    text(header, 13, 29, '⠿', 19, accent)
    text(
      header,
      36,
      30,
      clip(p.title, small ? 10 : 18),
      small ? 21 : 16,
      '#152e2a',
      700,
    )
    text(
      header,
      W - 17,
      29,
      v.items.filter((i) => i.status === 'pass' && !i.stale).length +
        ' / ' +
        v.items.length,
      small ? 20 : 14,
      '#536862',
      650,
    ).setAttribute('text-anchor', 'end')
    const overlay = selected && image
    const ratio = v.width / v.height || 1.34
    const w = Math.min(W - 28, 232 * ratio),
      h = w / ratio
    const ox = (W - w) / 2,
      oy = 60 + (232 - h) / 2
    if (overlay)
      draw(g, 'image', { href: image, x: ox, y: oy, width: w, height: h })
    const onWire = !overlay
    if (onWire) rect(g, ox, oy, w, h, '#f4f7f5', '#cedbd5', 5)
    if (small && onWire) {
      const failed = items.filter((i) => i.status === 'fail').length
      const pending = items.filter(
        (i) => i.status !== 'fail' && i.status !== 'pass',
      ).length
      const passed = items.length - pending - failed
      const groups = [
        [failed, '실패', colors.fail],
        [pending, '확인 필요', colors.unknown],
        [passed, '통과', colors.pass],
      ]
      groups.forEach(([count, name, color], i) => {
        text(g, 42, 120 + 62 * i, name, 25, '#334c45')
        text(g, 290, 120 + 62 * i, count + '건', 26, color, 700).setAttribute(
          'text-anchor',
          'end',
        )
      })
    } else if (!v.elements.length && onWire) {
      text(
        g,
        27,
        112,
        clip(v.items[0]?.text || '아직 정의된 요소가 없습니다', 20),
        14,
      )
      for (let i = 0; i < 3; i++)
        rect(g, 27, 144 + i * 21, 228 - i * 35, 9, '#cedbd5')
      text(g, 27, 249, '캡처하면 화면 요소가 표시됩니다', 13, '#536862')
    }
    const selectedKey = selected ? element : null
    const linked = (small && onWire ? [] : v.elements).map((e, i) => {
      const matches = items.filter((r) => r.element === e.key)
      const lead =
        matches.find((r) => r.status === 'fail') ||
        matches.find((r) => tone(r) !== 'pass') ||
        matches[0]
      const cell = 216 / Math.max(4, Math.min(6, v.elements.length))
      const cols = v.elements.length > 6 ? 2 : 1
      const box = v.measured
        ? [ox + e.x * w, oy + e.y * h, e.w * w, e.h * h]
        : [
            23 + (i % cols) * 151,
            72 + Math.floor(i / cols) * cell,
            294 / cols,
            cell - 10,
          ]
      return { e, i, box, lead, matches }
    })
    let callout
    for (const { e, i, box, lead, matches } of linked) {
      if (overlay && (mode === '시안' || !v.measured)) continue
      const [x, y, bw, bh] = box,
        hot = selectedKey === e.key
      const fg = hot ? '#fff' : e.tag === 'button' ? '#006b55' : '#334c45'
      const node = draw(g, 'g', {
        'data-element': e.key,
        opacity: !matches.length && filter !== '전체' && !hot ? 0.32 : 1,
      })
      const name = caption(e, i)
      draw(node, 'title', {}, [name, ...matches.map((m) => m.text)].join(' · '))
      const fill = overlay
        ? 'transparent'
        : hot
          ? '#006b55'
          : e.tag === 'button'
            ? '#e2f3ec'
            : e.tag === 'img'
              ? '#cedbd5'
              : '#fff'
      const stroke = hot ? '#006b55' : overlay ? 'transparent' : '#cedbd5'
      rect(node, x, y, bw, bh, fill, stroke, Math.min(5, bh / 4)).setAttribute(
        'stroke-width',
        hot ? 2 : 1,
      )
      if (!overlay && bh > 10 && bw > 22) {
        if (e.tag === 'img' && bw > 60 && bh > 25) {
          draw(node, 'path', {
            d:
              'M' +
              x +
              ' ' +
              y +
              ' l' +
              bw +
              ' ' +
              bh +
              ' M' +
              (x + bw) +
              ' ' +
              y +
              ' l-' +
              bw +
              ' ' +
              bh,
            stroke: '#9ccbbc',
          })
        } else {
          const size = Math.min(
            bh * 0.64,
            small ? 20 : e.tag === 'h1' ? 18 : 14,
          )
          text(
            node,
            x + bw / 2,
            y + bh / 2 + size * 0.34,
            clip(
              name,
              Math.floor(
                ((bw - 10) / size) * (/^[\d.\s:]+$/.test(name) ? 1.5 : 1),
              ),
            ),
            size,
            fg,
          ).setAttribute('text-anchor', 'middle')
        }
      }
      if (lead) {
        const r = small ? 13 : 8
        draw(node, 'circle', {
          cx: x + bw - 2,
          cy: y + 3,
          r,
          fill: color(lead),
          stroke: '#fff',
          'stroke-width': 2,
        })
        text(
          node,
          x + bw - 2,
          y + 3 + r * 0.45,
          lead.status === 'pass' ? '✓' : lead.status === 'fail' ? '!' : '·',
          r * 1.5,
          'white',
          750,
        ).setAttribute('text-anchor', 'middle')
        if (detail && (hot || (!selectedKey && !callout)))
          callout = { lead, x, y, bw, bh }
      }
    }
    if (callout && onWire) {
      const { lead, x, y, bh } = callout
      const top = y + bh > 250 ? y - 28 : y + bh + 3
      const tip = draw(g, 'g', {
        'pointer-events': 'none',
        'data-definition': lead.id,
      })
      rect(tip, 13, top, W - 26, 24, '#152e2a')
      text(
        tip,
        21,
        top + 16,
        clip(label(lead) + ' · ' + lead.text, 26),
        11,
        'white',
      )
    }
    const basis = v.sample ? '예시' : v.measured ? '캡처 기준' : '추정 배치'
    text(g, 15, H - 14, clip(p.path || '/', 16), small ? 17 : 12, '#536862')
    const fail = items.filter((i) => i.status === 'fail').length
    text(
      g,
      W - 15,
      H - 14,
      (fail ? '실패 ' + fail + '  ·  ' : '') + basis,
      small ? 17 : 12,
      fail ? '#b33b28' : '#536862',
    ).setAttribute('text-anchor', 'end')
  }
  function paint() {
    root.dataset.level =
      camera.k < 0.62 ? 'overview' : camera.k >= 1.16 ? 'detail' : 'screen'
    if (!pages.length) return
    scale.textContent = Math.round(camera.k * 100) + '%'
    svg.replaceChildren()
    const world = draw(svg, 'g', {
      transform:
        'translate(' + camera.x + ' ' + camera.y + ') scale(' + camera.k + ')',
    })
    const paths = new Map(pages.map((p) => [p.path, p]))
    const ids = new Map(pages.map((p) => [p.id, p]))
    for (const p of pages) {
      const links = new Set(
        view(p)
          .elements.map((e) => e.path && paths.get(e.path))
          .filter(Boolean),
      )
      for (const q of links) if (q !== p) edge(world, p, q, true)
      for (const id of p.dependencies || []) {
        const q = ids.get(id)
        if (q && p !== q && !links.has(q)) edge(world, p, q, false)
      }
    }
    for (const p of pages) if (p.id !== active) frame(world, p)
    frame(world, current())
  }

  function inspect() {
    const p = current(),
      v = view(p)
    panel.replaceChildren()
    panel.scrollTop = 0
    const list = v.elements.map((e, i) => [
      e.key,
      caption(e, i) +
        (v.elements.some((other) => other !== e && other.label === e.label)
          ? ' · ' + (i + 1)
          : ''),
    ])
    const target = v.elements.find((e) => e.key === element)
    if (!target) element = null
    const context = add(panel, 'div', 'im-context')
    add(context, 'b', '', p.title)
    if (target) button(context, '전체 요구사항 보기', () => select(p.id))
    if (mode === '시안' && p.views.length > 1) {
      const field = add(panel, 'label', 'im-design', '비교할 디자인')
      choose(
        field,
        '비교할 디자인',
        p.views.map((v) => [
          v.variant,
          v.variant
            .split('/')
            .pop()
            .replace(/^[a-f0-9]{8}-/, ''),
        ]),
        v.variant,
        (key) => {
          variants.set(active, key)
          element = null
          layer('시안')
        },
      )
    }
    if (list.length && save) {
      const elements = add(panel, 'details', 'im-elements')
      add(elements, 'summary', '', '요소 찾기 · ' + list.length)
      for (const [id, name] of list)
        button(elements, name, () => select(active, id))
    }
    const actions = add(panel, 'div', 'im-row')
    const run = (action, i) => act(action, p, v, i, target)
    if (!save || p.ready) button(actions, '결과 보기 ↗', () => run('result'))
    if (save)
      button(actions, p.ready ? '수정 요청' : '요구사항 작성', () =>
        run('request'),
      )
    const rows = v.items.filter(
      (i) => visible(i) && (!element || i.element === element),
    )
    add(
      panel,
      'b',
      'im-caption',
      (target?.label || '요구사항') + ' · ' + rows.length,
    )
    if (!rows.length) {
      add(
        panel,
        'div',
        'im-meta',
        element ? '이 요소에 연결된 조건이 없습니다.' : '해당 조건이 없습니다.',
      )
    }
    if (element && save) {
      const linkable = v.items.filter((i) => i.element !== element)
      if (linkable.length)
        choose(
          panel,
          '이 요소에 요구사항 연결',
          [['', '＋ 요구사항 연결'], ...linkable.map((i) => [i.id, i.text])],
          '',
          (key) => {
            const item = linkable.find((i) => i.id === key)
            if (item) link(item, element)
          },
        )
    }
    function link(i, key) {
      persist({
        op: 'link',
        page: p.id,
        item: i.id,
        version: i.version,
        variant: v.variant,
        record: v.record,
        element: key || null,
      })
    }
    for (const i of rows) {
      const item = add(panel, 'div', 'im-item')
      item.dataset.id = i.id
      const flags = add(item, 'div', 'im-meta')
      const mark = add(flags, 'b', '', label(i) + (i.approved ? ' · 승인' : ''))
      mark.style.color = color(i)
      flags.append(
        '  ·  ' +
          (i.detached
            ? '연결 확인 필요'
            : i.manual
              ? '직접 연결'
              : i.element
                ? v.sample
                  ? '예시'
                  : '자동 추정'
                : '화면 전체'),
      )
      add(item, 'div', 'im-text', i.text)
      if (i.expected && i.expected !== i.text)
        add(item, 'div', 'im-meta', '완료 조건 · ' + i.expected)
      if (i.reason) add(item, 'div', 'im-reason', i.reason)
      if (i.review)
        add(
          item,
          'div',
          'im-reason',
          'AI 검수 · ' +
            i.review +
            (i.reviewImages?.length
              ? ' · 기능 캡처 ' + i.reviewImages.length + '장'
              : ''),
        )
      if (i.source) add(item, 'div', 'im-meta', i.source)
      const buttons = add(item, 'div', 'im-row')
      if (p.ready) button(buttons, '검증', () => run('verify', i), 'im-primary')
      if (p.ready && p.aiReview)
        button(buttons, 'AI 검수', () => run('review', i))
      button(buttons, '근거·이력', () => run('proof', i))
      if (i.fixable) button(buttons, '수정 후 검증', () => run('fix', i))
      if (save) {
        const edit = add(item, 'details', 'im-elements')
        add(edit, 'summary', '', i.element ? '연결 변경' : '요소에 연결')
        choose(
          edit,
          '연결 대상 · ' + i.text,
          [['auto', '자동 추정'], ['', '화면 전체'], ...list],
          i.manual ? i.element || '' : 'auto',
          (key) => link(i, key),
        )
      }
    }
  }
  const policy = add(root, 'details', 'im-policy')
  root.insertBefore(policy, board)
  function refresh() {
    if (!pages.length) return
    const v = view(current())
    modes.replaceChildren()
    if (picture)
      for (const name of ['와이어', '실제 화면', '시안']) {
        const b = button(modes, name, () => layer(name))
        b.setAttribute('aria-pressed', mode === name)
        b.disabled =
          name === '실제 화면'
            ? !v.record
            : name === '시안'
              ? !v.variant
              : false
      }
    filters.replaceChildren()
    choose(
      filters,
      '지도 상태 필터',
      ['전체', '실패', '미검증', '승인 전'].map((s) => [
        s,
        s === '전체' ? '모든 상태' : s,
      ]),
      filter,
      (value) => {
        filter = value
        refresh()
      },
    )
    inspect()
    paint()
  }
  function update(next, id, initialElement) {
    scene = next
    const cols = Math.ceil(Math.sqrt(scene.pages.length * 1.4))
    const fresh = !pages.length
    pages = scene.pages.map((p, i) => ({
      ...p,
      pos: {
        ...(p.pos ||
          drafts.get(p.id) || {
            x: (i % cols) * (W + gap),
            y: Math.floor(i / cols) * (H + gap),
          }),
      },
    }))
    if (!pages.length) return
    const page = pages.find((p) => p.id === id) || current()
    if (active !== page.id) {
      element = undefined
      auto = true
    }
    active = page.id
    if (initialElement !== undefined) element = initialElement
    resetLayer()
    policy.replaceChildren()
    const policies = [
      ...new Set(scene.policies.filter((s) => s && s !== scene.name)),
    ]
    policy.hidden = !policies.length
    add(policy, 'summary', '', policies[0] || scene.name)
    for (const line of policies.slice(1)) add(policy, 'div', '', line)
    if (policies.length === 1)
      add(policy, 'div', '', scene.name + ' · 모든 화면에 적용')
    if (auto) fitAll()
    if (fresh && svg.clientWidth && camera.k < 0.62 && svg.clientWidth < 550)
      focus(active)
    refresh()
  }
  mapInput(svg, {
    view: () => camera,
    transform,
    zoomAt,
    select,
    focus,
    move(id, dx, dy) {
      const page = pages.find((p) => p.id === id)
      if (!page || saving) return
      auto = false
      page.pos.x += dx
      page.pos.y += dy
      paint()
    },
    finish(id) {
      const page = pages.find((p) => p.id === id)
      if (page && !save) drafts.set(id, { ...page.pos })
      if (page && save) persist({ op: 'position', page: id, point: page.pos })
    },
  })
  new ResizeObserver(() => {
    if (auto) fitAll()
  }).observe(svg)
  return { update }
}
