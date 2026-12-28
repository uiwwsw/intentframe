import { theme } from './theme.mjs'
function client(token) {
  const $ = (id) => document.getElementById(id)
  const bind = (id, fn) => ($(id).onclick = () => task(fn))
  let data,
    n,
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
      $('upload').value = ''
      image('designImage', null)
      compare(false)
    }
    const pages = data.nodes.filter((x) => x.qa)
    const count = pages.reduce((s, x) => s + x.qa.count, 0),
      total = pages.reduce((s, x) => s + x.qa.checks.length, 0)
    $('total').textContent = total
      ? '전체 ' +
        Math.floor((count * 100) / total) +
        '% (' +
        count +
        '/' +
        total +
        ')'
      : ''
    $('tree').replaceChildren()
    for (const item of data.nodes) {
      const button = el('button', '', $('tree'))
      button.classList.toggle('selected', item.id === n.id)
      const row = el('div', item.file, button)
      if (item.qa) {
        el('b', item.qa.percent + '%', row)
        meter(button, item.qa.count, item.qa.checks.length)
      }
      button.onclick = () =>
        task(async () => {
          if (discard()) await render(await api('state'), item.id)
        })
    }
    text.value = n.text
    dirty = false
    numbers()
    $('file').textContent = n.file
    $('qaFile').textContent = n.file
    $('editor').hidden = $('inspector').hidden = mode
    $('qa').hidden = !mode
    $('qaTab').classList.toggle('active', mode)
    $('editTab').classList.toggle('active', !mode)
    $('actions').hidden = mode
    $('run').hidden = !n.qa
    $('accept').hidden = !data.drift.length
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
    if (mode) await showQA()
  }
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
          '\n명세, 연결된 텍스트 자료와 해당 페이지 소스를 위 제공자에 전송합니다. 비용이 발생할 수 있습니다. 실행할까요?',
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
      mode = false
      await render(await api('state'))
    }
  })
  bind('qaTab', async () => {
    if (dirty) throw Error('먼저 저장하세요.')
    const page = n.qa ? n : data.nodes.find((x) => x.qa)
    if (!page) throw Error('페이지를 추가하세요.')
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
    const q = n.qa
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
              await api('review', { index: c.index, pass: box.checked }),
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
    const select = $('design'),
      previous = select.value
    select.replaceChildren()
    for (const f of n.designs) el('option', f, select)
    select.hidden = !n.designs.length
    if (n.designs.includes(previous)) select.value = previous
    if (!$('upload').files.length)
      image(
        'designImage',
        select.value
          ? (await api('picture', { design: select.value })).url
          : null,
      )
    image('actual', q.capture ? (await api('picture')).url : null)
    if ($('actual').hidden || $('designImage').hidden) compare(false)
    $('size').textContent = q.capture
      ? q.capture.width + ' × ' + q.capture.height
      : ''
    if (q.capture) {
      $('w').value = q.capture.width
      $('h').value = q.capture.height
    }
  }
  $('design').onchange = () =>
    task(async () => {
      $('upload').value = ''
      image(
        'designImage',
        (await api('picture', { design: $('design').value })).url,
      )
    })
  $('upload').onchange = () => {
    const file = $('upload').files[0]
    if (file) {
      const url = URL.createObjectURL(file)
      image('designImage', url)
      $('designImage').onload = () => URL.revokeObjectURL(url)
    }
  }
  bind('capture', async () => {
    status('Chrome에서 화면을 캡처하고 있습니다…')
    await render(
      await api('capture', {
        width: Number($('w').value),
        height: Number($('h').value),
      }),
    )
    status('캡처 완료 · ' + n.fields.path[0])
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
  task(async () => render(await api('state')))
}
export function html(nonce) {
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IntentFrame Studio</title><style>${theme}
[hidden]{display:none!important}button,input,select{font:inherit}button{font-size:14px;border-radius:6px}button.primary:hover{color:white}button:not(.primary):hover,button.active{background:#eeedff;color:#3630be;border-color:#8781e9}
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
</style><body><header><strong><span>[ ]</span> IntentFrame Studio</strong><button id="editTab" class="active">편집기</button><button id="qaTab">QA</button><div class="buttons" id="actions"><button id="run" hidden>AI 실행</button><button id="check">검증</button><button class="primary" id="save">저장</button></div></header>
<main><nav><div class="row"><b>명세</b><button id="add" aria-label="페이지 추가">＋</button></div><small id="total"></small><div class="file-buttons" id="tree"></div></nav>
<section id="editor"><h2 id="file">intent.md</h2><div class="editor"><pre aria-hidden="true" id="lines"></pre><textarea wrap="off" id="text" aria-label="Markdown" spellcheck="false"></textarea></div></section>
<aside id="inspector"><h2>적용 설정</h2><div id="form" class="inspector"></div><div id="limits"></div><h2>실행 기록</h2><div id="history"></div></aside>
<section hidden id="qa"><div class="row"><h2 id="qaFile"></h2><button id="side" class="active">나란히</button><button id="overlay">겹쳐 보기</button><button id="capture" class="primary">캡처</button></div>
<div class="row tools"><b>디자인</b><select id="design" aria-label="디자인"></select><input type="file" id="upload" accept="image/png,image/jpeg,image/webp" aria-label="비교 이미지"><b>뷰포트</b><input id="w" aria-label="너비" type="number" value="1280">×<input id="h" aria-label="높이" type="number" value="800"><label id="opacity" hidden>실제 화면 비율 <input id="alpha" aria-label="투명도" type="range" value="50"><span id="value">50%</span></label></div>
<div id="frames"><figure><figcaption>디자인</figcaption><div><img id="designImage" hidden alt="원본 디자인"><p>비교할 이미지를 선택하세요.</p></div></figure><figure><figcaption>실제 화면 <small id="size"></small></figcaption><div><img id="actual" hidden alt="실제 앱 캡처"><p>캡처를 눌러 화면을 확인하세요.</p></div></figure></div>
<div class="review"><div><h3>완료 조건</h3><div id="checks"></div></div><div><div class="row"><b>구현 진행률</b><b id="percent"></b></div><div id="bar"></div></div></div></section>
</main><footer id="footer"><span class="status"></span><span id="message" role="status">불러오는 중…</span><button id="accept" hidden>변경 승인</button></footer>
<script nonce="${nonce}">(${client.toString()})('${nonce}')</script></body></html>`
}
