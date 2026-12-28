import { studioTheme } from './studio-theme.mjs'
import { indicator } from './loading.mjs'
import { panel, evidenceUI } from './evidence-ui.mjs'
import { historyTheme } from './history-theme.mjs'
import { theme } from './theme.mjs'
function client(token, compose, setupEvidence, makeIndicator) {
  const $ = (id) => document.getElementById(id)
  const bind = (id, fn) => ($(id).onclick = () => task(fn))
  let data,
    n,
    home = !compose,
    mode = false,
    dirty = false,
    busy = false
  const text = $('text')
  const status = (s, bad = false) => {
    $('message').textContent = s
    $('footer').classList.toggle('bad', bad)
  }
  async function task(fn) {
    if (busy) return
    busy = true
    try {
      await fn()
    } catch (e) {
      status(e.message, true)
    } finally {
      busy = false
    }
  }
  async function api(action, params = {}) {
    if (action === 'save' && !request.checkValidity())
      throw Error(request.validationMessage)
    const r = await fetch('/api', {
      method: 'POST',
      headers: { 'X-Studio': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        id: n?.id,
        rev: n?.rev,
        revision: data?.revision,
        ...params,
      }),
    })
    const result = await r.json()
    if (!r.ok) throw Error(result.error)
    return result
  }
  const el = (tag, s, parent) => {
    const e = document.createElement(tag)
    e.textContent = s
    parent.append(e)
    return e
  }
  const evidence = setupEvidence({ $, el, task, api, render, status })

  let advanced = false
  const request = $('request')
  const start = '<!-- intentframe:request -->',
    end = '<!-- /intentframe:request -->'
  function parts(raw) {
    const lines = raw.split('\n')
    const a = lines.findIndex((l) => l.trim() === start)
    const b = lines.findIndex((l) => l.trim() === end)
    if (a >= 0 && b > a)
      return {
        before: lines.slice(0, a),
        body: lines.slice(a + 1, b).join('\n'),
        after: lines.slice(b + 1),
      }
    let from = 0
    while (
      from < lines.length &&
      (!lines[from].trim() || /^# /.test(lines[from]))
    )
      from++
    let to = from
    while (
      to < lines.length &&
      !/^\s*(?:#|```|<!--|(?:[-*+]\s+)?[a-zA-Z][\w-]*\s*=)/.test(lines[to])
    )
      to++
    while (to > from && !lines[to - 1].trim()) to--
    return {
      before: lines.slice(0, from),
      body: lines.slice(from, to).join('\n'),
      after: lines.slice(to),
    }
  }
  function listFiles() {
    $('linked').textContent = text.value
      .split('\n')
      .filter((l) => /^\s*(design|plan|references?)\s*=/.test(l))
      .map((l) => l.replace('./resources/', '').replace(/[0-9a-f]{8}-/, ''))
      .join(' · ')
  }
  request.oninput = () => {
    if (request.value.includes(start) || request.value.includes(end)) {
      request.setCustomValidity('예약된 문서 구분자는 사용할 수 없습니다.')
      request.reportValidity()
      return
    }
    request.setCustomValidity('')
    const { before, after } = parts(text.value)
    text.value = [...before, start, request.value, end, ...after].join('\n')
    text.oninput()
  }
  bind('extend', async () => {
    if (!request.reportValidity()) return
    const version = $('version').value.trim()
    if (!version) return $('version').focus()
    request.value = (
      request.value.trimEnd() +
      '\n\n[버전 ' +
      version +
      ']\n'
    ).trimStart()
    request.oninput()
    request.focus()
    request.setSelectionRange(request.value.length, request.value.length)
    $('version').value = ''
  })
  function controls() {
    document.body.classList.toggle('basic', !advanced)
    $('advanced').textContent = advanced ? '기본 모드' : '고급 모드'
    $('advanced').setAttribute('aria-pressed', String(advanced))
    $('inspector').hidden = home || mode || !advanced
    $('check').hidden = !advanced
    $('run').hidden = !advanced || !n.qa
    $('markdown').hidden = advanced ? false : true
    $('plain').hidden = advanced
    $('simulation').hidden = !advanced
    $('file').textContent = advanced
      ? n.file
      : n.qa
        ? '요구사항 · ' + n.fields.path[0]
        : n.id === 'project'
          ? '프로젝트 설명'
          : n.file
    request.value = parts(text.value).body
    request.setCustomValidity('')
    listFiles()
  }
  bind('advanced', async () => {
    if (!request.checkValidity()) return request.reportValidity()
    advanced = !advanced
    controls()
  })
  bind('versions', async () => {
    const box = $('savedBriefs')
    if (!box.hidden) {
      box.hidden = true
      return
    }
    box.replaceChildren()
    const items = (await api('history')).filter((x) =>
      ['saved', 'original'].includes(x.type),
    )
    if (!items.length) el('small', '저장된 변경 이력이 없습니다.', box)
    const seen = new Set()
    for (const item of items) {
      if (seen.has(item.brief)) continue
      seen.add(item.brief)
      const details = el('details', '', box)
      el(
        'summary',
        new Date(item.at).toLocaleString() +
          ' · ' +
          (item.type === 'saved' ? '저장한 내용' : '변경 전 원문'),
        details,
      )
      const pre = el('pre', '', details)
      details.ontoggle = () => {
        if (details.open && !pre.textContent)
          task(async () => {
            const raw = atob(
              (await api('evidence', { digest: item.brief })).content,
            )
            const source = new TextDecoder().decode(
              Uint8Array.from(raw, (c) => c.charCodeAt(0)),
            )
            pre.textContent = advanced ? source : parts(source).body || source
          })
      }
    }
    box.hidden = false
  })
  function simulate() {
    const panel = $('loadingSample')
    const value = $('loadingChoice').value
    panel.replaceChildren()
    const reuse = value === 'previous' && !$('actual').hidden
    panel.append(makeIndicator(value, reuse))
    if (reuse) {
      const img = el('img', '', panel)
      img.src = $('actual').src
      img.alt = '이전 데이터 예시'
    }
    $('loadingNote').textContent =
      value === 'previous'
        ? '같은 사용자·요청의 이전 결과가 있을 때만 유지합니다. 없으면 스켈레톤을 표시합니다.'
        : '느린 응답을 가정한 예시입니다. 실제 측정 기록은 검수 근거에서 확인하세요.'
  }
  $('loadingChoice').onchange = simulate
  bind('applyLoading', async () => {
    const { text: updated } = await api('patch', {
      text: n.text,
      key: 'loading',
      value: $('loadingChoice').value,
    })
    if (updated === n.text) return
    await render(await api('save', { text: updated }))
    status(
      '로딩 설정을 저장했습니다. 변경된 요구사항은 다음 구현에 반영됩니다.',
    )
  })
  function numbers() {
    $('lines').textContent = text.value
      .split('\n')
      .map((_, i) => i + 1)
      .join('\n')
    $('lines').scrollTop = text.scrollTop
  }
  text.onscroll = () => ($('lines').scrollTop = text.scrollTop)
  text.oninput = () => {
    dirty = true
    listFiles()
    numbers()
    status('저장되지 않은 변경 사항 · 설정값은 검증 후 갱신됩니다.')
  }
  window.onbeforeunload = (e) => {
    if (dirty) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  const discard = () => !dirty || confirm('저장하지 않은 수정 내용을 버릴까요?')
  function form(settings) {
    $('form').replaceChildren()
    for (const [key, title, list] of [
      ['loading', '로딩 방식', ['auto', 'skeleton', 'spinner', 'previous']],
      ['agent', '에이전트', ['codex', 'claude']],
      ['model', '모델'],
      ['reasoning', '추론 강도', ['minimal', 'low', 'medium', 'high', 'xhigh']],
      ['strategy', '전략', ['economy', 'balanced', 'quality', 'custom']],
    ]) {
      const label = el('label', title, $('form'))
      const field = el(list ? 'select' : 'input', '', label)
      if (list)
        for (const opt of new Set([...list, settings[key]]))
          el('option', opt, field)
      field.value = settings[key]
      field.onchange = () =>
        task(async () => {
          text.value = (
            await api('patch', { key, value: field.value, text: text.value })
          ).text
          text.oninput()
        })
    }
    const limits = []
    if (settings.budget !== undefined) limits.push('$' + settings.budget)
    if (settings.tokens !== undefined || settings.tokensPerPage !== undefined)
      limits.push((settings.tokens ?? settings.tokensPerPage) + ' 토큰')
    $('limits').textContent = limits.length
      ? '한도 · ' + limits.join(' / ')
      : ''
  }
  function meter(box, count, total) {
    const p = el('progress', '', box)
    p.max = total
    p.value = count
  }
  async function render(state, id = n?.id) {
    data = state
    const prev = n
    n = data.nodes.find((x) => x.id === id) ?? data.nodes[0]
    if (!n.qa) mode = false
    if (prev?.id !== n.id) {
      $('design').replaceChildren()
      image('designImage', null)
      solo()
    }
    const pages = data.nodes.filter((x) => x.qa)
    const count = pages.reduce((s, x) => s + x.qa.count, 0),
      total = pages.reduce((s, x) => s + x.qa.checks.length, 0)
    $('total').textContent = total
      ? '검사 전체 ' +
        Math.floor((count * 100) / total) +
        '% (' +
        count +
        '/' +
        total +
        ')'
      : ''
    $('total').hidden = home
    $('tree').replaceChildren()
    for (const item of data.nodes) {
      const button = el('button', '', $('tree'))
      button.classList.toggle('selected', item.id === n.id)
      const row = el('div', item.file, button)
      if (item.qa && !home) {
        el('b', '검사 ' + item.qa.percent + '%', row)
        meter(button, item.qa.count, item.qa.checks.length)
      }
      button.onclick = () =>
        task(async () => {
          if (discard()) {
            home = false
            await render(await api('state'), item.id)
          }
        })
    }
    $('version').value = ''
    text.value = n.text
    dirty = false
    numbers()
    $('file').textContent = n.file
    $('qaFile').textContent = n.file
    $('overview').hidden = !home
    $('homeTab').classList.toggle('active', home)
    $('editor').hidden = $('inspector').hidden = mode || home
    $('add').disabled = data.flow.phase === 'running'
    $('add').hidden = !!n.existing
    if (home) dashboard(pages)
    $('tree').querySelector('.selected')?.classList.toggle('selected', !home)
    $('qa').hidden = !mode
    $('qaTab').classList.toggle('active', mode)
    $('editTab').classList.toggle('active', !mode && !home)
    $('actions').hidden = mode || home
    $('run').hidden = !n.qa
    $('accept').hidden =
      !data.drift.length ||
      home ||
      !!data.errors.length ||
      !!data.pending.length
    $('savedBriefs').hidden = true
    controls()
    form(n.settings)
    const rows = data.usage.filter((r) => !n.qa || r.id === n.id).reverse()
    $('history').textContent = rows.length ? '' : '실행 기록이 없습니다.'
    for (const r of rows)
      el(
        'p',
        r.id +
          ' · ' +
          new Date(r.at).toLocaleString() +
          '\n요청 ' +
          r.agent +
          ' / ' +
          r.requestedModel +
          ' / ' +
          r.requestedReasoning +
          '\n응답 모델 ' +
          (r.model ?? '미확인') +
          ' · 추론 ' +
          (r.reasoning ?? '미확인') +
          '\n' +
          (r.tokens ?? '미확인') +
          ' 토큰 · ' +
          (r.cost === null ? '비용 미확인' : '$' + r.cost) +
          (r.applied ? ' · 반영' : ' · 미반영'),
        $('history'),
      )
    status(
      data.errors.join(' · ') ||
        (data.pending.length
          ? '구현 대기 ' + data.pending.length + '건'
          : data.drift.length
            ? '변경 검토 필요 · ' + data.drift.join(', ')
            : '명세 검증 완료'),
      !!data.errors.length,
    )
    if (home && !data.flow.issues.length)
      status(
        data.flow.phase === 'running'
          ? '구현 중 · ' + data.flow.current
          : data.drift.length
            ? '변경 검토 대기 · ' + data.drift.length + '개 파일'
            : '명세 검증 완료',
      )
    if (mode) await showQA()
  }

  function criteria(p) {
    return p.qa.checks.filter((c) => c.index !== undefined)
  }
  function dashboard(pages) {
    const f = data.flow
    const all = pages.flatMap(criteria)
    const entries = [
      [
        '구현된 페이지',
        pages.filter((p) => p.implemented).length,
        pages.length,
      ],
      ['직접 확인한 완료 조건', all.filter((c) => c.pass).length, all.length],
    ]
    $('metrics').replaceChildren()
    for (const [name, count, total] of entries) {
      const box = el('article', '', $('metrics'))
      el('small', name, box)
      el(
        'strong',
        (total ? Math.floor((100 * count) / total) : 0) +
          '%  ·  ' +
          count +
          ' / ' +
          total,
        box,
      )
      meter(box, count, total)
    }
    const [title, description, action] = {
      blocked: [
        '요구사항을 확인해 주세요',
        f.issues.join(' · '),
        pages.length ? '명세 수정' : '페이지 추가',
      ],
      ready: [
        '구현할 준비가 됐습니다',
        f.queue.length + '개 페이지의 요구사항과 연결 자료를 확인했습니다.',
        '구현하기',
      ],
      running: [
        '페이지를 구현하고 있습니다',
        (f.current || '') +
          ' · ' +
          (f.pausing
            ? '현재 페이지를 저장한 뒤 멈춥니다.'
            : '다음 페이지는 순서대로 처리합니다.'),
        f.pausing ? '정지 대기 중' : '일시정지',
      ],
      paused: [
        '구현이 중단됐습니다',
        (f.last || '') +
          ' · ' +
          f.reason +
          ' 남은 페이지 ' +
          f.queue.length +
          '개',
        '이어서 구현',
      ],
      qa: [
        '구현 결과를 확인해 주세요',
        '실제 화면을 캡처하고 요구사항별로 동작을 확인하세요.',
        'QA 시작',
      ],
      done: [
        '검수가 끝났습니다',
        '모든 페이지의 완료 조건을 확인했습니다.',
        'QA 다시 보기',
      ],
    }[f.phase]
    $('project').textContent =
      (data.nodes[0].fields.heading?.[0] || '프로젝트') +
      '  /  ' +
      data.nodes[0].settings.framework
    $('headline').textContent = title
    $('summary').textContent = description
    $('next').textContent = action
    $('next').disabled = f.pausing
    $('routes').replaceChildren()
    for (const p of pages) {
      const row = el('button', '', $('routes'))
      row.className = 'route'
      const name = el('span', p.fields.title?.[0] || p.id, row)
      name.className = 'name'
      el('small', p.fields.path[0], name)
      const checks = criteria(p)
      el(
        'small',
        p.id === f.current
          ? '구현 중'
          : p.qa.percent === 100
            ? '검수 완료'
            : p.implemented
              ? 'QA 대기'
              : p.id === f.last
                ? '중단'
                : '구현 대기',
        row,
      ).className = 'status'
      el(
        'b',
        checks.filter((c) => c.pass).length + ' / ' + checks.length + ' 확인',
        row,
      ).className = 'percent'
      row.onclick = () => task(() => openPage(p, p.implemented))
    }
  }
  async function openPage(page, qa) {
    home = false
    mode = qa
    await render(await api('state'), page.id)
  }
  async function advance() {
    const f = data.flow,
      pages = data.nodes.filter((p) => p.qa)
    if (f.phase === 'running') return render(await api('pause'))
    if (f.phase === 'blocked') {
      if (!pages.length) {
        const name = prompt('페이지 경로 (예: login)')
        if (name) {
          home = false
          await render(await api('create', { name }), 'routes/' + name)
        }
        return
      }
      return openPage(
        data.nodes.find(
          (p) =>
            f.issues[0].startsWith(p.file) ||
            f.issues[0].startsWith(p.id + ' '),
        ) || data.nodes[0],
        false,
      )
    }
    if (['qa', 'done'].includes(f.phase)) {
      const page =
        pages.find((p) => criteria(p).some((c) => !c.pass)) ||
        pages.find((p) => p.qa.percent !== 100) ||
        pages[0]
      await openPage(page, true)
      const index = n.variants.findIndex((v) =>
        v.checks.some((c) => c.index !== undefined && !c.pass),
      )
      if (index >= 0) {
        $('design').selectedIndex = index
        await showQA()
      }
      return
    }
    const plan = f.queue.map((id) => {
      const p = pages.find((x) => x.id === id)
      return p.file + ' · ' + p.settings.agent + ' / ' + p.settings.model
    })
    if (
      confirm(
        plan.join('\n') +
          '\n\n명세, 연결된 텍스트 자료, 디자인 이미지(Codex)와 페이지 소스를 각 제공자에게 전송합니다. 비용이 발생할 수 있습니다. 구현 후 로컬 앱을 실행하고 시안별로 자동 캡처할까요?',
      )
    )
      await render(await api('start', { execute: true }))
  }
  bind('next', advance)
  bind('homeTab', async () => {
    if (!discard()) return
    mode = false
    home = true
    await render(await api('state'))
  })
  bind('begin', async () => {
    const saved = dirty
      ? await api('save', { text: text.value })
      : await api('state')
    home = true
    mode = false
    await render(saved)
    if (['ready', 'paused'].includes(data.flow.phase)) await advance()
  })
  setInterval(() => {
    if (home && !busy && data)
      task(async () => {
        const fresh = await api('state')
        if (JSON.stringify(fresh) !== JSON.stringify(data)) await render(fresh)
      })
  }, 1800)
  $('attachments').onchange = () =>
    task(async () => {
      const files = Array.from($('attachments').files)
      const kind = $('kind').value
      $('attachments').value = ''
      for (const file of files) {
        if (file.size > 20 * 1024 * 1024 || !file.size)
          throw Error('파일당 1바이트~20MB까지 첨부할 수 있습니다.')
        const content = await new Promise((ok, fail) => {
          const reader = new FileReader()
          reader.onload = () => ok(reader.result.split(',')[1])
          reader.onerror = () => fail(reader.error)
          reader.readAsDataURL(file)
        })
        const { ref } = await api('attach', { kind, name: file.name, content })
        text.value = text.value.trimEnd() + '\n' + kind + ' = ' + ref + '\n'
        text.oninput()
        text.scrollTop = text.scrollHeight
      }
      status('파일을 복사했습니다. 저장하면 명세에 연결됩니다.')
    })
  bind('save', async () => {
    await render(await api('save', { text: text.value }))
    if (!data.errors.length)
      status(
        '저장 완료 · ' +
          n.file +
          (data.drift.length ? ' · 변경 검토 필요' : ''),
      )
  })
  bind('check', async () => {
    const v = await api('check', { text: text.value })
    form(v.settings)
    status(
      v.changed
        ? '설정 형식 확인 완료 · 저장 후 자료와 구현을 검사합니다.'
        : v.errors.join(' · ') || '명세 검증 완료',
      !v.changed && !!v.errors.length,
    )
  })
  bind('accept', async () => {
    if (dirty) throw Error('먼저 저장하세요.')
    if (
      confirm(
        '프로젝트 전체의 소스와 명세 변경을 검토했나요? 현재 상태를 기준으로 기록합니다.',
      )
    )
      await render(await api('accept'))
  })
  bind('add', async () => {
    if (!discard()) return
    const name = prompt('페이지 경로 (예: login 또는 shop/cart)')
    if (name) {
      home = false
      mode = false
      await render(await api('create', { name }), 'routes/' + name)
    }
  })
  bind('run', async () => {
    if (dirty) throw Error('먼저 저장하세요.')
    const req = await api('run')
    if (req.issues.length) throw Error(req.issues.join(' · '))
    if (
      !confirm(
        req.agent +
          ' ' +
          req.args.join(' ') +
          '\n명세, 연결된 텍스트 자료, 디자인 이미지(Codex)와 해당 페이지 소스를 위 제공자에 전송합니다. 비용이 발생할 수 있습니다. 구현 후 로컬 앱을 실행하고 시안별로 자동 캡처할까요?',
      )
    )
      return
    status('에이전트 실행 중…')
    const result = await api('run', { execute: true })
    await render(await api('state'))
    status(result.question ?? '구현 반영 · 변경 내용을 검토하세요.')
  })
  bind('editTab', async () => {
    if (discard()) {
      home = false
      mode = false
      await render(
        await api('state'),
        n.qa ? n.id : data.nodes.find((x) => x.qa)?.id,
      )
    }
  })
  bind('qaTab', async () => {
    if (dirty) throw Error('먼저 저장하세요.')
    const page = n.qa ? n : data.nodes.find((x) => x.qa)
    if (!page) throw Error('페이지를 추가하세요.')
    home = false
    mode = true
    await render(await api('state'), page.id)
  })
  function image(id, url) {
    const img = $(id)
    if (url) img.src = url
    else img.removeAttribute('src')
    img.hidden = !url
    img.nextElementSibling.hidden = !!url
  }
  async function showQA() {
    const select = $('design')
    const previous = select.value
    select.replaceChildren()
    for (const [i, f] of n.designs.entries()) {
      const opt = el(
        'option',
        (n.variants[i].capture ? '✓ ' : '') +
          f
            .split('/')
            .pop()
            .replace(/^[a-f0-9]{8}-/, ''),
        select,
      )
      opt.value = f
    }
    select.hidden = !n.designs.length
    $('designHint').hidden = !!n.designs.length
    if (n.designs.includes(previous)) select.value = previous
    const variant = select.value
    const q = n.variants[select.selectedIndex] || n.qa
    $('checks').replaceChildren()
    for (const c of q.checks) {
      const label = el('label', '', $('checks')),
        box = el('input', '', label)
      box.type = 'checkbox'
      box.checked = c.pass
      box.disabled = c.index === undefined || !q.capture
      label.append(' ' + c.name)
      box.onchange = () =>
        task(async () => {
          try {
            await render(
              await api('review', {
                variant,
                record: q.capture?.record,
                index: c.index,
                pass: box.checked,
              }),
            )
          } catch (e) {
            box.checked = !box.checked
            throw e
          }
        })
    }
    $('percent').textContent =
      q.percent + '% (' + q.count + '/' + q.checks.length + ')'
    $('bar').replaceChildren()
    meter($('bar'), q.count, q.checks.length)
    image('actual', null)
    image('designImage', null)
    if (variant)
      image(
        'designImage',
        (await api('picture', { variant, design: variant })).url,
      )
    if (q.capture) image('actual', (await api('picture', { variant })).url)
    $('size').textContent = q.capture
      ? q.capture.width + ' × ' + q.capture.height
      : ''
    $('capture').textContent = q.capture ? '다시 캡처' : '캡처'
    $('captureAll').hidden = n.designs.length < 2
    $('overlay').disabled = !q.capture || !variant
    $('side').disabled = !variant || !q.capture
    if (!variant || !q.capture) solo()
    $('loadingChoice').value = n.settings.loading || 'auto'
    simulate()
    for (const key of ['pixels', 'monkey', 'plan'])
      $('test-' + key).checked = !!q.policy[key]
    $('test-pixels').disabled = !variant
    $('repeat').checked = false
    $('repeat').disabled = !variant || !q.policy.pixels
    const life = q.capture?.lifecycle
    $('finalResult').textContent = [
      q.policy.pixels
        ? q.capture?.score?.exact
          ? '픽셀 일치'
          : '픽셀 미통과'
        : '',
      q.policy.monkey
        ? '몽키 테스트 ' +
          (life?.monkey?.completed ?? 0) +
          '/50 ' +
          (life?.monkey?.pass
            ? '통과'
            : '미통과 ' + (life?.monkey?.reason || ''))
        : '',
      q.policy.plan
        ? life?.planPass
          ? '기획서 통과'
          : '기획서 미통과 · ' +
            (life?.planIssues?.join(' · ') || '시나리오 확인 필요')
        : '',
    ]
      .filter(Boolean)
      .join(' · ')
    await evidence(n, variant, q)
  }
  $('design').onchange = () => task(showQA)
  async function snap(variant) {
    try {
      return await api('capture', { variant })
    } catch (e) {
      await render(await api('state'))
      throw e
    }
  }
  $('test-pixels').onchange = () => {
    $('repeat').disabled = !$('test-pixels').checked
    $('repeat').checked = false
  }
  bind('finalRun', async () => {
    const variant = $('design').value
    const policy = Object.fromEntries(
      ['pixels', 'monkey', 'plan'].map((k) => [k, $('test-' + k).checked]),
    )
    const repeat = policy.pixels && $('repeat').checked
    if (
      repeat &&
      !confirm(
        n.settings.agent +
          '에 명세, 기획 텍스트, 코드와 이미지(Codex)를 보내 최대 3회 수정합니다. 비용이 발생할 수 있습니다. 시작할까요?',
      )
    )
      return
    const button = $('finalRun')
    button.disabled = true
    try {
      status('최종 테스트 중…')
      await render(await api('capture', { variant, policy }))
      if (policy.pixels) compare(true)
      for (let round = 1; repeat && round <= 3; round++) {
        const shot = n.variants[n.designs.indexOf(variant)]?.capture
        if (!shot?.score || shot.score.exact) break
        status('픽셀 차이 수정 중 · ' + round + ' / 3')
        const result = await api('feedback', {
          variant,
          execute: true,
          record: shot.record,
          message:
            '원본 디자인과 다른 ' +
            shot.score.changed +
            '개 픽셀을 없애세요. 레이아웃, 글꼴, 간격, 색상을 비교하고 실제 기능과 접근성을 유지하세요. 이미지를 화면 전체에 덮지 마세요.',
        })
        await render(result.state)
        if (result.warning) throw Error(result.warning)
        compare(true)
      }
      status(
        $('finalResult').textContent || '기본 검사 완료',
        $('finalResult').textContent.includes('미통과'),
      )
    } catch (e) {
      await render(await api('state'))
      throw e
    } finally {
      button.disabled = false
    }
  })
  bind('capture', async () => {
    status('Chrome에서 화면을 캡처하고 있습니다…')
    await render(await snap($('design').value))
    status('캡처 완료 · ' + n.fields.path[0])
  })
  bind('captureAll', async () => {
    if (
      n.variants.some((v) => v.checked.length) &&
      !confirm(
        '전체 캡처를 갱신하면 이 페이지의 완료 조건을 다시 확인해야 합니다. 계속할까요?',
      )
    )
      return
    for (const [i, variant] of n.designs.entries()) {
      status('디자인 캡처 중 · ' + (i + 1) + ' / ' + n.designs.length)
      await render(await snap(variant))
    }
    status('모든 디자인 캡처 완료')
  })
  function compare(overlay) {
    if (overlay && ($('actual').hidden || $('designImage').hidden))
      throw Error('비교할 이미지와 캡처를 모두 준비하세요.')
    $('frames').classList.remove('solo')
    $('solo').classList.remove('active')
    $('frames').classList.toggle('overlay', overlay)
    $('opacity').hidden = !overlay
    $('side').classList.toggle('active', !overlay)
    $('overlay').classList.toggle('active', overlay)
  }
  function solo() {
    compare(false)
    $('frames').classList.add('solo')
    $('side').classList.remove('active')
    $('solo').classList.add('active')
  }
  bind('solo', solo)
  bind('side', () => compare(false))
  bind('overlay', () => compare(true))
  $('alpha').oninput = () => {
    $('frames').style.setProperty('--alpha', $('alpha').value / 100)
    $('value').textContent = $('alpha').value + '%'
  }
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault()
      if (!mode) $('save').click()
    }
  })
  task(async () => {
    const initial = await api('state')
    await render(
      initial,
      compose ? initial.nodes.find((p) => p.qa)?.id : undefined,
    )
  })
}
export function html(nonce, compose = false) {
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IntentFrame Studio</title><style>${theme}
[hidden]{display:none!important}button,input,select{font:inherit}button{transition:none;font-size:14px;border-radius:6px}button.primary:hover{color:white}button:not(.primary):hover,button.active{background:#eeedff;color:#3630be;border-color:#8781e9}
header{gap:14px}header strong{font-weight:700;margin:0 auto 0 0;letter-spacing:-.5px;font-size:19px}strong span{color:#3933cf;font:bold 22px monospace}header>button{border:none}
h2{font-size:18px;margin-bottom:20px}main>*{min-width:0}nav .file-buttons button{border:0;width:100%;overflow-wrap:anywhere;padding:10px}nav .file-buttons button.selected{background:#ecebff;color:#3630be}
#tree div,.row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
progress{width:100%;height:6px;accent-color:#4235d3;margin-top:9px;border:0;border-radius:8px;overflow:hidden;background:#e0e0ec}progress::-webkit-progress-bar{background:#e0e0ec}progress::-webkit-progress-value{background:#4235d3}
#total,small,#limits,#history{font-size:13px;color:#686876}#total{display:block;margin:8px 0 14px}#editor{padding:0}#file{padding:18px;margin:0;border-bottom:1px solid #dddde5}.editor pre{overflow:hidden}.editor textarea{min-width:0;white-space:pre}
aside .inspector input,aside .inspector select{width:64%}aside h2:nth-of-type(2){border-top:1px solid #dddde5;padding-top:20px;margin-top:26px}#history{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7}#history p{margin-bottom:20px}
footer{font-size:14px;gap:5px}#message{overflow:auto;max-height:42px;flex:1}footer.bad{color:#b62b3b}footer.bad .status{background:#b62b3b}#qa{grid-column:2/4;overflow:auto;display:block;padding:24px}
#qa h2{margin:0 auto 0 0}#qa input,#qa select{padding:6px;border:1px solid #d6d6df;border-radius:5px;max-width:190px}#qa input[type=number]{width:78px}#qa .tools{margin:18px 0;justify-content:flex-start}
#frames{display:grid;grid-template-columns:1fr 1fr;gap:15px}figure,.review{min-width:0;border:1px solid #d6d6df;border-radius:10px;overflow:hidden;background:#f6f6fb}
figcaption{padding:12px 16px;font-weight:600;border-bottom:1px solid #dddde5;height:46px}figure div{background:repeating-conic-gradient(#eeeef3 0 25%,#fff 0 50%) 0/20px 20px;min-height:180px}figure img{width:100%;display:block}figure p{padding:70px 10px;text-align:center;color:#666}
#frames.overlay{display:grid;grid-template-columns:1fr}#frames.overlay figure{grid-area:1/1}#frames.overlay figure+figure{background:transparent;opacity:var(--alpha,.5)}.overlay figure+figure div,.overlay figure+figure figcaption{background:transparent;color:transparent}.overlay figure+figure small{display:none}
.review{margin-top:18px;background:white;padding:18px;display:grid;grid-template-columns:1fr 1fr;gap:20px}.review h3{font-size:16px;margin-bottom:14px}#checks label{display:block;margin:9px 0;font-size:14px}input{accent-color:#4136cc}
@media(max-width:768px){body{overflow:auto;display:block}header{flex-wrap:wrap;padding:12px;gap:6px}main{display:block;height:auto}#editor{height:420px}#qa{padding:12px}#frames:not(.overlay),.review{grid-template-columns:1fr}footer{position:sticky;bottom:0;min-height:48px}nav{max-height:220px}.editor pre{padding:12px 6px}}
#overview .wrap{width:100%;padding:clamp(16px,4vw,52px) clamp(12px,3vw,36px)}#overview .hero,#overview article,#overview .pages{border:1px solid #e0e0eb;border-radius:14px;padding:24px}main.grid-main>#overview{background:#f7f8fc;display:block}#overview .hero{padding:32px;overflow-wrap:anywhere}#overview .hero h1{font-size:27px;letter-spacing:-1px}#overview .hero p{line-height:1.7;margin:10px 0 22px}#overview .hero button{padding:12px 26px;font-weight:600}#overview .metrics article small,#overview .pages .route small.status{color:#58586c;font-size:14px}#overview .metrics article strong{font-size:22px;margin:12px 0}#overview .pages button.route{border:0;border-radius:0;border-top:1px solid #e9e9ef;padding:16px 6px;text-align:left;gap:20px;overflow-wrap:anywhere}#overview .name{font-weight:600}#overview .name small{display:block;font-weight:400;margin-top:6px}#overview .percent{color:#3933bf}.attachments{border-top:1px solid #dddde5;padding:14px}.attachments input{max-width:100%;min-width:0;flex:1 1 150px;font-size:13px}.attachments small{display:block;margin-top:10px}.attachments select{padding:6px;border:1px solid #dddde5;border-radius:6px}button:disabled{opacity:.6;cursor:wait}
@media(max-width:1050px){header{flex-wrap:wrap;gap:4px;padding:10px}header button{padding:8px}body{grid-template-rows:auto minmax(0,1fr) 45px}}
@media(max-width:768px){main.grid-main{display:flex;flex-direction:column;height:auto}main.grid-main:has(#overview:not([hidden])) nav{order:2}#overview .hero,#overview article,#overview .pages{padding:16px}#overview .hero h1{font-size:21px}#overview .pages button.route{grid-template-columns:1fr auto auto;gap:8px}header strong{width:100%;padding:6px}#editor{height:510px}}
${historyTheme}
#frames.solo{display:block}#frames.solo figure:first-child{display:none}
#frames.solo #surface{width:fit-content;max-width:100%;margin:auto}
#frames.solo #actual{max-width:100%;max-height:44vh;width:auto}
#frames #surface{position:relative;min-height:0}
#actual{cursor:crosshair}
#pin{transform:translate(-50%,-50%);pointer-events:none}
.feedback{padding:18px;border:1px solid #dcdeea;border-radius:10px;margin:14px 0}
.feedback .row{margin-top:10px}.feedback #location{margin-right:auto;color:#524db2;border:0;cursor:pointer}.feedback #location:disabled{cursor:default;opacity:1;color:#626476}
#qa .audit {font-size:14px;margin:12px 0;justify-content:flex-start;gap:18px}
#feedbackStatus:not(:empty){margin-top:12px;font-size:14px}
#historyPanel .entry{overflow-wrap:anywhere;padding:16px}
.entry img{display:block;max-width:100%;max-height:65vh;margin:14px auto}
.recordTools{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.recordTools button{font-size:13px;padding:6px 10px;max-width:100%;overflow-wrap:anywhere}
#historyPanel summary{display:list-item}#historyPanel summary:hover{color:#3933bf}
@media(max-width:768px){.feedback{padding:12px}.feedback #location{width:100%}#qa .audit{gap:6px}#qa h2{width:100%}#qa button{padding:8px}}
.basic #editor{grid-column:2/4}#editor .briefBar{padding-right:14px;border-bottom:1px solid #dddde5}#editor #file{border:0}#plain{display:flex;flex-direction:column;gap:14px;flex:1;min-height:155px;padding:24px}#plain label{font-weight:600}#request{flex:1;resize:none;font:inherit;line-height:1.8;padding:18px;border:1px solid #d2d3df;border-radius:10px;min-height:96px}#linked{color:#515473;overflow-wrap:anywhere;font-size:14px;margin-bottom:12px}#savedBriefs,#simulation{padding:14px 18px;border:1px solid #dfe0eb;max-height:290px;overflow:auto;border-radius:8px}#savedBriefs pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0}#simulation summary,#savedBriefs summary{cursor:pointer;font-size:14px;font-weight:600}#simulation .row{margin:12px 0;justify-content:flex-start}#loadingNote{font-size:13px;color:#5c5f73}#loadingSample{margin:12px auto;background:white;border:1px solid #ddd;max-width:520px}#loadingSample img{width:100%}header{gap:6px}header button{padding:8px 10px}#advanced{color:#4a45ae}
@media(max-width:768px){#plain{padding:12px}#editor{height:auto;min-height:520px;overflow:visible}#request{min-height:190px}#markdown{min-height:320px}header button{padding:8px 6px}}
#editor{overflow:auto}.versionTools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.versionTools input{width:155px;font-size:14px;border:1px solid #d7dbe5;border-radius:7px;padding:8px}#savedBriefs{flex-shrink:0}
${studioTheme}</style><body><header><strong><span>[ ]</span> IntentFrame Studio</strong><button id="homeTab">진행 상황</button><button id="editTab" class="active">편집기</button><button id="qaTab">QA</button><button id="advanced">고급 모드</button><div class="buttons" id="actions"><button id="run" hidden>이 페이지만 실행</button><button id="check">검증</button><button id="save">저장</button></div></header>
<main class="grid-main"><nav><div class="row"><b>명세</b><button id="add" aria-label="페이지 추가">＋</button></div><small id="total"></small><div class="file-buttons" id="tree"></div></nav>
<section hidden id="overview"><div class="wrap"><div class="hero"><div class="eyebrow" id="project"></div><h1 id="headline"></h1><p id="summary"></p><button id="next" class="primary"></button></div><div class="metrics" id="metrics"></div><div class="pages"><h2>페이지별 진행 상황</h2><div id="routes"></div></div></div></section>
<section id="editor"><div class="row briefBar"><h2 id="file">요구사항</h2><button id="versions">저장 기록</button></div><div id="savedBriefs" hidden></div><div id="plain"><div class="row"><label for="request">어떤 기능이 필요한가요?</label><div class="versionTools"><input id="version" aria-label="버전 이름" maxlength="48" placeholder="버전 이름 (예: 1.1)"><button id="extend">＋ 변경 요청 추가</button></div></div><textarea id="request" placeholder="예: 이메일로 로그인하고 원래 보던 페이지로 돌아가게 해 주세요."></textarea></div><div id="markdown" class="editor"><pre aria-hidden="true" id="lines"></pre><textarea wrap="off" placeholder="이 페이지에서 사용자가 할 수 있어야 하는 일을 적어 주세요." id="text" aria-label="Markdown" spellcheck="false"></textarea></div><div class="attachments"><div id="linked"></div><div class="row"><select id="kind" aria-label="자료 종류"><option value="design">디자인</option><option value="plan">기획</option><option value="references">참고</option></select><input id="attachments" aria-label="자료 첨부" type="file" multiple><button id="begin" class="primary">저장 후 시작</button></div><small>파일당 최대 20MB · 구현 시 텍스트와 디자인 이미지(Codex)가 AI에 전달됩니다.</small><small>요구사항과 첨부는 Git에 커밋하면 공유됩니다. 저장 이력과 QA 기록은 로컬에 남습니다.</small></div></section>
<aside id="inspector"><h2>적용 설정</h2><div id="form" class="inspector"></div><div id="limits"></div><h2>실행 기록</h2><div id="history"></div></aside>
<section hidden id="qa"><div class="row"><h2 id="qaFile"></h2><button id="solo" class="active">결과</button><button id="side">나란히</button><button id="overlay">겹쳐 보기</button><button id="capture" class="primary">캡처</button></div>
<div class="row tools"><b>디자인</b><select id="design" aria-label="디자인"></select><button id="captureAll" hidden>전체 캡처</button><small id="designHint">디자인이 없으면 편집기에서 첨부하세요.</small><label id="opacity" hidden>실제 화면 비율 <input id="alpha" aria-label="투명도" type="range" value="50"><span id="value">50%</span></label></div>
<div id="frames" class="solo"><figure><figcaption>디자인</figcaption><div><img id="designImage" hidden alt="원본 디자인"><p>비교할 이미지를 선택하세요.</p></div></figure><figure><figcaption>실제 화면 <small id="size"></small></figcaption><div id="surface"><img id="actual" hidden alt="실제 앱 캡처"><p>캡처를 눌러 화면을 확인하세요.</p><i id="pin" hidden></i></div></figure></div><div class="row audit"><b id="renderState"></b><small id="visual"></small></div><details id="simulation" hidden><summary>로딩 화면 미리보기</summary><div class="row"><select id="loadingChoice" aria-label="로딩 화면"><option value="auto">자동</option><option value="skeleton">스켈레톤</option><option value="spinner">로딩 표시</option><option value="previous">이전 데이터 유지</option></select><button id="applyLoading">페이지에 적용</button></div><p id="loadingNote"></p><div id="loadingSample"></div></details><details id="final"><summary>최종 테스트</summary><div class="row"><label><input id="test-pixels" type="checkbox"> 픽셀 차이 0개</label><label><input id="test-monkey" type="checkbox"> 몽키 테스트 50회</label><label><input id="test-plan" type="checkbox"> 기획서 시나리오 필수</label></div><small>선택한 검사는 이 시안의 완료 조건에 추가됩니다. 기획서(.md, .txt)에 ‘버튼 → 표시 문구’를 적어 주세요.</small><div class="row"><label><input id="repeat" type="checkbox" disabled> 픽셀 차이가 있으면 AI로 최대 3회 수정</label><button id="finalRun" class="primary">테스트 실행</button></div><small>실행하면 캡처를 갱신하고 직접 확인한 조건은 초기화합니다.</small><p id="finalResult" role="status"></p></details>${panel}
<div class="review"><div><h3>완료 조건</h3><div id="checks"></div></div><div><div class="row"><b>검사 통과율</b><b id="percent"></b></div><div id="bar"></div></div></div></section>
</main><footer id="footer"><span class="status"></span><span id="message" role="status">불러오는 중…</span><button id="accept" hidden>변경 승인</button></footer>
<script nonce="${nonce}">(${client.toString()})('${nonce}',${!!compose},${evidenceUI.toString()},${indicator.toString()})</script></body></html>`
}
