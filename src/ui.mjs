import { theme } from './theme.mjs'
function client(token, compose) {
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
      compare(false)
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
    text.value = n.text
    dirty = false
    numbers()
    $('file').textContent = n.file
    $('qaFile').textContent = n.file
    $('overview').hidden = !home
    $('homeTab').classList.toggle('active', home)
    $('editor').hidden = $('inspector').hidden = mode || home
    $('add').disabled = data.flow.phase === 'running'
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
          '\n\n명세, 연결된 텍스트 자료, 디자인 이미지(Codex)와 페이지 소스를 각 제공자에게 전송합니다. 비용이 발생할 수 있습니다. 구현을 시작할까요?',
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
          '\n명세, 연결된 텍스트 자료, 디자인 이미지(Codex)와 해당 페이지 소스를 위 제공자에 전송합니다. 비용이 발생할 수 있습니다. 실행할까요?',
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
      await render(await api('state'))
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
    if (!q.capture || !variant) compare(false)
    $('size').textContent = q.capture
      ? q.capture.width + ' × ' + q.capture.height
      : ''
    $('capture').textContent = q.capture ? '다시 캡처' : '캡처'
    $('captureAll').hidden = n.designs.length < 2
    $('overlay').disabled = !q.capture || !variant
  }
  $('design').onchange = () => task(showQA)
  async function snap(variant) {
    let width = 1280,
      height = 800
    if (variant) {
      const img = new Image()
      img.src = (await api('picture', { variant, design: variant })).url
      await img.decode()
      const density = Number(variant.match(/@([234])x[.]\w+$/i)?.[1] || 1)
      const scale = Math.max(
        density,
        img.naturalWidth / 12000,
        img.naturalHeight / 12000,
        Math.sqrt((img.naturalWidth * img.naturalHeight) / 12000000),
      )
      width = Math.max(1, Math.floor(img.naturalWidth / scale))
      height = Math.max(1, Math.floor(img.naturalHeight / scale))
    }
    return api('capture', { variant, width, height })
  }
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
    $('frames').classList.toggle('overlay', overlay)
    $('opacity').hidden = !overlay
    $('side').classList.toggle('active', !overlay)
    $('overlay').classList.toggle('active', overlay)
  }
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
</style><body><header><strong><span>[ ]</span> IntentFrame Studio</strong><button id="homeTab">진행 상황</button><button id="editTab" class="active">편집기</button><button id="qaTab">QA</button><div class="buttons" id="actions"><button id="run" hidden>이 페이지만 실행</button><button id="check">검증</button><button id="save">저장</button></div></header>
<main class="grid-main"><nav><div class="row"><b>명세</b><button id="add" aria-label="페이지 추가">＋</button></div><small id="total"></small><div class="file-buttons" id="tree"></div></nav>
<section hidden id="overview"><div class="wrap"><div class="hero"><div class="eyebrow" id="project"></div><h1 id="headline"></h1><p id="summary"></p><button id="next" class="primary"></button></div><div class="metrics" id="metrics"></div><div class="pages"><h2>페이지별 진행 상황</h2><div id="routes"></div></div></div></section>
<section id="editor"><h2 id="file">intent.md</h2><div class="editor"><pre aria-hidden="true" id="lines"></pre><textarea wrap="off" placeholder="이 페이지에서 사용자가 할 수 있어야 하는 일을 적어 주세요." id="text" aria-label="Markdown" spellcheck="false"></textarea></div><div class="attachments"><div class="row"><select id="kind" aria-label="자료 종류"><option value="design">디자인</option><option value="plan">기획</option><option value="references">참고</option></select><input id="attachments" aria-label="자료 첨부" type="file" multiple><button id="begin" class="primary">저장 후 시작</button></div><small>파일당 최대 20MB · AI에 텍스트 자료와 디자인 이미지(Codex)를 전달합니다.</small></div></section>
<aside id="inspector"><h2>적용 설정</h2><div id="form" class="inspector"></div><div id="limits"></div><h2>실행 기록</h2><div id="history"></div></aside>
<section hidden id="qa"><div class="row"><h2 id="qaFile"></h2><button id="side" class="active">나란히</button><button id="overlay">겹쳐 보기</button><button id="capture" class="primary">캡처</button></div>
<div class="row tools"><b>디자인</b><select id="design" aria-label="디자인"></select><button id="captureAll" hidden>전체 캡처</button><small id="designHint">디자인이 없으면 편집기에서 첨부하세요.</small><label id="opacity" hidden>실제 화면 비율 <input id="alpha" aria-label="투명도" type="range" value="50"><span id="value">50%</span></label></div>
<div id="frames"><figure><figcaption>디자인</figcaption><div><img id="designImage" hidden alt="원본 디자인"><p>비교할 이미지를 선택하세요.</p></div></figure><figure><figcaption>실제 화면 <small id="size"></small></figcaption><div><img id="actual" hidden alt="실제 앱 캡처"><p>캡처를 눌러 화면을 확인하세요.</p></div></figure></div>
<div class="review"><div><h3>완료 조건</h3><div id="checks"></div></div><div><div class="row"><b>검사 통과율</b><b id="percent"></b></div><div id="bar"></div></div></div></section>
</main><footer id="footer"><span class="status"></span><span id="message" role="status">불러오는 중…</span><button id="accept" hidden>변경 승인</button></footer>
<script nonce="${nonce}">(${client.toString()})('${nonce}',${!!compose})</script></body></html>`
}
