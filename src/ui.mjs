import { reviewRail } from './review-rail.mjs'
import { mountSkills } from './skill-view.mjs'
import { diffVersions } from './version-diff.mjs'
import { drawVersionHistory } from './version-view.mjs'
import { materialKind, picker, receiveFiles } from './material.mjs'
import { requirementTree } from './tree-model.mjs'
import { mountReview, mountRecords } from './review-ui.mjs'
import { filterTree } from './facets.mjs'
import { mountTree } from './tree-ui.mjs'
import { drawBranches, moveBranch } from './outline-view.mjs'
import { mountMap } from './map-ui.mjs'
import { zoomAt, fit } from './geometry.mjs'
import { mapInput } from './map-input.mjs'
import { readFileSync } from 'node:fs'
const treeCSS = readFileSync(new URL('./tree.css', import.meta.url), 'utf8')
const mapCSS = readFileSync(new URL('./map.css', import.meta.url), 'utf8')
import { registerUI, registerStyle } from './register-ui.mjs'
import { projectSection } from './config.mjs'
import { goalFields, goalStyle, cliButtons } from './projects.mjs'
import { requestStatus } from './request-status.mjs'
import { studioTheme } from './studio-theme.mjs'
import { indicator } from './loading.mjs'
import { panel, evidenceUI } from './evidence-ui.mjs'
import { historyTheme } from './history-theme.mjs'
import { theme } from './theme.mjs'
function client(
  token,
  compose,
  setupEvidence,
  makeIndicator,
  requestStatus,
  setupRegister,
  makeMap,
  zoomAt,
  fit,
  mapInput,
  drawBranches,
  moveBranch,
  requirementTree,
  mountTree,
  drawVersionHistory,
  diffVersions,
  materialKind,
  receiveFiles,
  mountSkills,
  reviewRail,
  projectSection,
  mountReview,
  mountRecords,
  filterTree,
) {
  const $ = (id) => document.getElementById(id)
  const bind = (id, fn) => ($(id).onclick = () => task(fn))
  let data,
    n,
    dirty = false,
    busy = false
  const text = $('text')
  const goal = () => ({
    agent: $('projectAgent').value,
    purpose: $('purpose').value,
    output: $('output').value,
    database: $('database').value,
    infrastructure: $('infrastructure').value,
  })
  let goalChanged = false
  const diagnostics = new Map()
  function cliWarning() {
    const warning = $('cliWarning'),
      id = n?.qa ? n.settings.agent : $('projectAgent').value,
      r = diagnostics.get(id)
    warning.hidden =
      !r ||
      !!(
        r.usable &&
        r.auth !== 'login' &&
        (id !== 'codex' || r.auth === 'ready')
      ) ||
      data?.flow.phase === 'running'
    if (!warning.hidden) {
      warning.textContent = r.name + ' · ' + r.label + ' · 연결 설정 열기'
      warning.onclick = () => $('setupCli').click()
    }
  }
  document.addEventListener('cli-result', (e) => {
    diagnostics.set(e.detail.id, e.detail)
    cliWarning()
  })
  function cliHint() {
    const option = $('projectAgent').selectedOptions[0]
    $('installCodex').hidden =
      option?.value !== 'codex' || option.dataset.installed === 'true'
    $('agentHint').textContent =
      option?.value === 'custom'
        ? '이 컴퓨터에서 INTENTFRAME_CUSTOM_CLI로 지정한 신뢰하는 실행 파일만 사용합니다.'
        : (option?.dataset.installed === 'true'
            ? '기존 CLI 로그인을 사용합니다.'
            : '이 컴퓨터에서 실행 파일을 찾지 못했습니다.') +
          ' CLI를 바꾸면 프로젝트 모델은 기본값으로 돌아갑니다.'
  }
  function fillGoal(settings) {
    $('platform').hidden =
      !!data?.nodes?.some((page) => page.existing) ||
      settings.framework === 'custom'
    $('infrastructure').value = settings.infrastructure || 'auto'
    $('database').value = settings.database || 'auto'
    platformHint(settings.framework)
    if ($('projectAgent').value !== settings.agent) {
      $('projectAgent').value = settings.agent
      cliHint()
      document.dispatchEvent(new Event('check-cli'))
    }
    cliWarning()
    $('output').value = settings.output
    $('purpose').value = settings.purpose || ''
    $('outputHint').textContent =
      $('output').selectedOptions[0]?.dataset.hint || ''
  }
  function platformHint(framework) {
    const sqlite =
      framework === 'vanilla' && $('infrastructure').value !== 'static'
    const db = $('database')
    db.querySelector('[value=sqlite]').disabled = !sqlite
    if (!sqlite && db.value === 'sqlite') db.value = 'auto'
    const name = {
      sqlite: 'SQLite',
      indexeddb: 'IndexedDB',
      none: '저장 안 함',
      auto: sqlite ? 'SQLite' : 'IndexedDB',
    }[db.value]
    $('platform').querySelector('summary').textContent =
      'DB와 실행 환경 · ' +
      name +
      ' / ' +
      ($('infrastructure').value === 'static' ? '정적 사이트' : '로컬 서버')
    $('platformHint').textContent =
      name === 'SQLite'
        ? '로컬 데이터는 .intentframe/data/app.sqlite에 저장됩니다. 정적 빌드는 브라우저 저장소를 사용합니다.'
        : name === 'IndexedDB'
          ? '데이터는 브라우저와 접속 주소별로 저장됩니다.'
          : '앱에 기본 저장소를 추가하지 않습니다.'
  }
  $('database').onchange = $('infrastructure').onchange = () => {
    platformHint(data.nodes[0].settings.framework)
    goalChanged = true
    text.oninput()
  }
  $('projectAgent').onchange =
    $('output').onchange =
    $('purpose').oninput =
      () => {
        cliHint()
        goalChanged = true
        $('outputHint').textContent =
          $('output').selectedOptions[0].dataset.hint
        text.oninput()
      }
  const status = (s, bad = false) => {
    $('message').textContent = s
    $('footer').classList.toggle('bad', bad)
  }
  let queuedFeature
  function selectFeature(item) {
    if (busy) {
      queuedFeature = { id: item.id, page: n.id }
      return
    }
    task(() => selectCheck(item))
  }
  async function task(fn) {
    if (busy) return
    busy = true
    $('modeToggle').disabled =
      $('historyLimit').disabled =
      $('featureInfo').inert =
      $('reqBack').disabled =
      $('deleteRequirement').disabled =
        true
    $('runOutline').inert = true
    $('next').disabled = $('run').disabled = true
    $('design').disabled = true
    $('recordFeatures').disabled = true
    try {
      await fn()
    } catch (e) {
      status(e.message, true)
    } finally {
      busy = false
      $('modeToggle').disabled =
        $('historyLimit').disabled =
        $('featureInfo').inert =
        $('reqBack').disabled =
        $('deleteRequirement').disabled =
          false
      $('runOutline').inert = false
      $('next').disabled = !!data?.flow.pausing
      $('run').disabled = data?.flow.phase === 'running'
      $('design').disabled = false
      $('recordFeatures').disabled = false
      const next = queuedFeature
      queuedFeature = null
      if (
        next &&
        next.page === n?.id &&
        !editingItem &&
        !$('qa').hidden &&
        !n.outlineDraft
      ) {
        const item = n.verification.items.find((i) => i.id === next.id)
        if (item) selectFeature(item)
      }
    }
  }
  async function api(action, params = {}) {
    const runtimeQuery =
      action === 'doctor' || action === 'cliRuntime' || action === 'stopCli'
    if (
      !runtimeQuery &&
      groupDirty &&
      ![
        'applyGroups',
        'history',
        'versions',
        'evidence',
        'source',
        'timeline',
        'picture',
        'state',
      ].includes(action)
    )
      throw Error('먼저 상세 요구사항 선택을 저장하세요.')
    if (
      !runtimeQuery &&
      outlineDirty &&
      ![
        'saveOutline',
        'splitBranch',
        'dismissOutline',
        'state',
        'picture',
        'history',
        'versions',
        'source',
        'timeline',
        'evidence',
      ].includes(action)
    )
      throw Error('편집한 페이지 구성을 먼저 저장하세요.')
    if (action === 'save' && !request.checkValidity())
      throw Error(request.validationMessage)
    if (
      dirty &&
      [
        'feedback',
        'capture',
        'accept',
        'review',
        'run',
        'verifyPage',
        'candidate',
        'selection',
        'decision',
        'applyGroups',
        'saveOutline',
        'splitBranch',
        'applyDrafts',
        'propose',
        'exportReport',
        'recordFeatures',
      ].includes(action)
    )
      throw Error('먼저 요구사항을 저장하세요.')
    const needsAgent =
      !params.qaItem &&
      params.execute &&
      [
        'planPages',
        'planFeatures',
        'splitBranch',
        'feedback',
        'run',
        'start',
        'saveOutline',
        'propose',
        'selection',
      ].includes(action) &&
      params.mode !== 'verify'
    if (needsAgent && n?.qa) {
      const id = n.settings.agent
      const [check] = await api('doctor', { agent: id })
      diagnostics.set(id, check)
      cliWarning()
      if (!$('cliWarning').hidden)
        throw Error(
          check.name + ' · ' + check.label + ' · 연결 설정을 확인하세요.',
        )
    }
    const r = await fetch('/api', {
      method: 'POST',
      headers: { 'X-Studio': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        id: n?.id,
        rev: n?.rev,
        revision: data?.revision,
        ...(action === 'save' && goalChanged && n?.id === 'project'
          ? { goal: goal() }
          : {}),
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
  $('mcp').ontoggle = async () => {
    if (!$('mcp').open) return
    try {
      $('mcpText').value = JSON.stringify(await api('mcpConfig'), null, 2)
    } catch (e) {
      status(e.message, true)
    }
  }
  bind('copyMcp', async () => {
    $('mcpText').select()
    if (!$('mcpText').value) throw Error('연결 설정을 먼저 불러오세요.')
    await navigator.clipboard.writeText($('mcpText').value)
    status('MCP 설정을 복사했습니다.')
  })
  let qaMode = null
  const getQa = () => qaMode
  const evidence = setupEvidence({
    getQa,
    receiveFiles,
    $,
    el,
    task,
    api,
    render,
    status,
    requestStatus,
    preview,
  })

  let advanced = false
  const request = $('request')
  // Keep the scrollable workspace clear of the one active floating composer.
  const fields = [request, $('requestText')]
  const docks = [
    $('requestDock'),
    $('itemDock'),
    document.querySelector('.feedback'),
  ]
  const style = document.documentElement.style
  const autoResize = (field) => {
    if (!field.getClientRects().length) return
    if (
      !$('work').classList.contains('pageComposer') ||
      $('work').classList.contains('composeMore')
    ) {
      field.style.removeProperty('height')
      return
    }
    const scroll = field.scrollTop
    field.style.height = '0px'
    field.style.height = field.scrollHeight + 'px'
    field.scrollTop = scroll
  }
  for (const field of fields) {
    field.addEventListener('input', () => autoResize(field))
    field.addEventListener('compositionend', () => autoResize(field))
  }
  const reserve = () => {
    const height = Math.max(
      0,
      ...docks.map((d) =>
        getComputedStyle(d).position === 'fixed' ? d.offsetHeight : 0,
      ),
    )
    style.setProperty('--dockH', height + 'px')
    style.setProperty('--footH', $('footer').offsetHeight + 'px')
  }
  const observer = new ResizeObserver(reserve)
  for (const box of [...docks, $('footer')]) observer.observe(box)
  const refreshComposer = () => {
    fields.forEach(autoResize)
    reserve()
  }
  window.addEventListener('resize', refreshComposer)
  $('brief').addEventListener('toggle', refreshComposer)
  const dockVisibility = new MutationObserver(refreshComposer)
  dockVisibility.observe($('work'), {
    attributes: true,
    attributeFilter: ['class'],
  })
  const viewport = window.visualViewport
  const keyboard = () => {
    const offset =
      viewport && viewport.scale === 1
        ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
        : 0
    style.setProperty('--keyboard', offset + 'px')
  }
  viewport?.addEventListener('resize', keyboard)
  viewport?.addEventListener('scroll', keyboard)
  const start = '<!-- intentframe:request -->',
    end = '<!-- /intentframe:request -->'
  function parts(raw) {
    const lines = raw.split('\n')
    const section = n?.id === 'project' && projectSection(raw)
    if (section) {
      const { start, end } = section
      return {
        before: lines.slice(0, start),
        body: lines.slice(start + 1, end < 0 ? lines.length : end).join('\n'),
        after: end < 0 ? [] : lines.slice(end + 1),
      }
    }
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
    if (/^## (요구사항|requirements)$/i.test(lines[from]?.trim())) from++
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
  const materialKeys = ['design', 'plan', 'references', 'requirements']
  const pending = new Map()
  function preview(name, type, content) {
    const dialog = $('sourceDialog')
    $('sourceTitle').textContent = name
    const body = $('sourceBody')
    body.replaceChildren()
    if (/^image\/(png|jpeg|webp)$/.test(type)) {
      const image = el('img', '', body)
      image.alt = name
      image.src = 'data:' + type + ';base64,' + content
    } else if (/\.(md|txt|csv|json|markdown)$/i.test(name)) {
      el(
        'pre',
        new TextDecoder().decode(
          Uint8Array.from(atob(content), (c) => c.charCodeAt(0)),
        ),
        body,
      )
    } else el('p', '이 파일은 다운로드해서 확인하세요.', body)
    $('sourceDownload').href = 'data:application/octet-stream;base64,' + content
    $('sourceDownload').download = name
    dialog.showModal()
  }
  $('closeSource').onclick = () => $('sourceDialog').close()
  function listFiles() {
    const box = $('linked')
    box.replaceChildren()
    const entries = []
    const sourceLines = text.value.split('\n')
    const folder = n.file.slice(0, n.file.lastIndexOf('/') + 1)
    for (const [index, line] of sourceLines.entries()) {
      const match = line.match(
        /^\s*(design|plan|reference|requirements)\s*=\s*(.+)$/i,
      )
      if (!match) continue
      const key = match[1] === 'reference' ? 'references' : match[1]
      const ref = (
        match[2].match(/^!\[요청 이미지\]\(([^()]+)\)$/)?.[1] || match[2]
      ).trim()
      const file = ref.startsWith('./') ? folder + ref.slice(2) : ref
      const linked = n.resources.find(
        (r) => r.file === file || (r.key === key && r.url === ref),
      )
      if (
        key === 'requirements' &&
        (!/\.(png|jpe?g|webp)$/i.test(file) ||
          (!pending.has(file) && !linked?.file))
      )
        continue
      entries.push({ key, ref, file, index })
    }
    for (const resource of n.resources) {
      if (
        !materialKeys.includes(resource.key) ||
        dirty ||
        entries.some((e) => e.file === resource.file || e.ref === resource.url)
      )
        continue
      entries.push({
        key: resource.key,
        file: resource.file,
        ref: resource.url || resource.file,
      })
    }
    for (const { key, file, ref, index } of entries) {
      const name =
        ref
          .split('/')
          .pop()
          .replace(/^[a-f0-9]{8}-/, '') || ref
      if (
        /^https?:\/\//i.test(ref) &&
        key === 'requirements' &&
        parts(text.value).body.includes(ref)
      )
        continue
      const row = el('div', '', box)
      const local = pending.get(file)
      if (/^https?:/i.test(ref))
        el('small', '링크만 전달 · 자동 열람 안 함', row)
      else if (/\.(pdf|pptx|docx)$/i.test(name))
        el('small', '본문 추출 · 그림은 이미지로 별도 첨부', row)
      else if (!/\.(png|jpe?g|webp|md|markdown|txt|json|csv)$/i.test(name))
        el('small', '원본 보관 · 읽을 수 있는 자료 필요', row)
      if (local || n.resources.some((r) => file && r.file === file)) {
        const open = el('button', name, row)
        open.title = '원본 보기 · ' + ref
        open.onclick = () =>
          task(async () => {
            const data = local || (await api('source', { file }))
            preview(name, data.type, data.content)
          })
      } else el('span', ref, row)
      if (local) el('small', '저장 전', row)
      if (index !== undefined) {
        if (
          advanced &&
          n.qa &&
          ['requirements', 'design'].includes(key) &&
          /^\.\/resources\/[0-9a-f]{8}-[\p{L}\p{N}@._-]+\.(png|jpe?g|webp)$/iu.test(
            ref,
          )
        ) {
          const toggle = el(
            'button',
            key === 'design' ? '비교 기준 해제' : '비교 기준으로 사용',
            row,
          )
          toggle.onclick = () => {
            sourceLines[index] =
              key === 'design'
                ? 'requirements = ![요청 이미지](' + ref + ')'
                : 'design = ' + ref
            text.value = sourceLines.join('\n')
            text.oninput()
          }
        }
        const remove = el('button', '×', row)
        remove.setAttribute('aria-label', name + ' 연결 해제')
        remove.title = '첨부에서 빼기'
        remove.onclick = () => {
          text.value = sourceLines.filter((_, i) => i !== index).join('\n')
          pending.delete(file)
          text.oninput()
          status(
            '연결을 해제했습니다. 원본 파일은 유지됩니다. 저장하면 반영됩니다.',
          )
        }
      }
    }
    const urls = new Set(
      parts(text.value).body.match(/https?:\/\/[^\s<>"\]]+/gi) || [],
    )
    for (const value of urls) {
      let url
      const href = value.replace(/[.,!?;]+$/, '').replace(/\)$/, '')
      try {
        url = new URL(href)
      } catch {
        continue
      }
      if (!['http:', 'https:'].includes(url.protocol)) continue
      const row = el('div', '', box)

      const open = el('a', url.hostname + url.pathname, row)
      open.href = url.href
      open.target = '_blank'
      open.rel = 'noopener noreferrer'
      open.title = href
      el('small', '주소만 저장', row)
    }
    $('inputCount').textContent =
      (dirty ? '편집 중 · ' : '') +
      (box.children.length
        ? '자료 ' + box.children.length + '개'
        : '글 또는 파일')
  }
  let previewing = false
  function openChecks() {
    $('reviewPanel').hidden = false
    $('showChecks').setAttribute('aria-expanded', 'true')
    atlas.update(data.scene, n.id)
  }
  $('togglePages').onclick = () => {
    const opened = document.body.classList.toggle('showPages')
    $('togglePages').setAttribute('aria-expanded', String(opened))
  }
  $('editPage').onclick = () => {
    if ($('work').classList.contains('composeMore')) $('composeMore').click()
    $('brief').open = true
    $('brief').scrollIntoView({ block: 'start' })
    if (!advanced) request.focus({ preventScroll: true })
  }
  $('showChecks').onclick = () => {
    if ($('reviewPanel').hidden) {
      openChecks()
      $('requirementsProgress').open = true
      $('reviewPanel').scrollIntoView({ block: 'start' })
    } else {
      $('reviewPanel').hidden = true
      $('showChecks').setAttribute('aria-expanded', 'false')
    }
  }
  $('closeChecks').onclick = () => {
    $('showChecks').click()
    $('showChecks').focus()
  }
  $('showHistory').onclick = () => {
    $('historyFilter').value = 'all'
    if ($('proof').open) $('historyFilter').onchange()
    $('proof').open = true
    $('proof').scrollIntoView({ block: 'start' })
  }
  request.oninput = () => {
    if (n.id === 'project') {
      const { before, after } = parts(text.value)
      const next = [
        ...before,
        '## 프로젝트 설명',
        request.value,
        '## IntentFrame',
        ...after,
      ].join('\n')
      const section = projectSection(next)
      if (
        !section ||
        section.end !== before.length + 1 + request.value.split('\n').length
      ) {
        request.setCustomValidity(
          '코드 블록을 닫고, 설정 구분자 ## IntentFrame은 설명에 단독으로 쓰지 마세요.',
        )
        request.reportValidity()
        return
      }
      request.setCustomValidity('')
      text.value = next
      text.oninput()
      return
    }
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
    request.dispatchEvent(new Event('input'))
    request.focus()
    request.setSelectionRange(request.value.length, request.value.length)
    $('version').value = ''
  })
  function controls() {
    document.body.classList.toggle('basic', !advanced)
    $('work').classList.toggle('pageComposer', !advanced && !!n.qa)
    $('work').classList.toggle(
      'singleStart',
      !advanced &&
        !!n.qa &&
        $('qa').hidden &&
        !n.outline &&
        !n.outlineDraft &&
        data.flow.phase !== 'running',
    )
    drawTree(n, data.scene, advanced, data.flow.phase === 'running')
    $('advanced').textContent = advanced ? '기본 모드' : '고급 모드'
    $('advanced').setAttribute('aria-pressed', String(advanced))
    $('inspector').hidden = !advanced
    $('check').hidden = !advanced
    $('saveOrganize').hidden = !advanced || !n.qa
    $('reverse').hidden = !n.existing || !n.qa
    $('run').hidden = !n.qa
    $('run').disabled = busy || data.flow.phase === 'running'
    $('run').textContent = n.implemented
      ? '이 페이지 다시 구현'
      : '이 페이지 구현·검증'
    $('markdown').hidden = advanced ? false : true
    $('plain').hidden = advanced
    $('projectOptions').hidden = advanced || n.id !== 'project'
    request.hidden = advanced
    $('simulation').hidden = !advanced
    $('file').textContent = advanced
      ? n.file
      : n.qa
        ? '요청 원본 · ' + n.file
        : n.id === 'project'
          ? '프로젝트 설명 · intent.md'
          : n.file
    const project = n.id === 'project'
    $('work').classList.toggle('projectFile', project)
    $('versionTools').hidden = project
    $('requestLabel').textContent = project
      ? '프로젝트 설명 · intent.md'
      : '어떤 기능이 필요한가요?'
    request.placeholder = project
      ? '어떤 서비스인가요? 사용할 기술과 모든 기능에 적용할 규칙을 자유롭게 적으세요.'
      : '요청·링크 입력 또는 이미지·파일 드래그'
    request.value = parts(text.value).body
    request.setCustomValidity('')
    listFiles()
    planLabel()
    autoResize(request)
  }
  bind('advanced', async () => {
    if (!request.checkValidity()) return request.reportValidity()
    if (n.id === 'project') {
      const update = await api('goal', {
        text: text.value,
        goal: goalChanged ? goal() : undefined,
      })
      text.value = update.text
      goalChanged = false
      fillGoal(update)
      numbers()
    }
    advanced = !advanced
    $('brief').open = true
    controls()
  })
  bind('reverse', async () => {
    const { draft } = await api('reverse')
    const present = new Set(text.value.split('\n').map((l) => l.trim()))
    const facts = draft
      .split('## 완료 조건')[1]
      ?.split('## 참고 자료')[0]
      .trim()
      .split('\n')
      .filter((l) => !present.has(l.trim()))
    if (!facts?.length) return status('새로 찾은 화면 요소가 없습니다.')
    text.value =
      text.value.trimEnd() + '\n\n## 완료 조건\n' + facts.join('\n') + '\n'
    advanced = true
    controls()
    text.oninput()
    text.focus()
    text.setSelectionRange(text.value.length, text.value.length)
    text.scrollTop = text.scrollHeight
    status(
      '기존 코드에서 찾은 완료 조건 ' +
        facts.length +
        '개를 추가했습니다. 검토 후 저장하세요.',
    )
  })
  bind('versions', async () => {
    const box = $('savedBriefs')
    if (!box.hidden) {
      box.hidden = true
      return
    }
    box.replaceChildren()
    const items = (await api('history')).filter((x) =>
      [
        'saved',
        'original',
        'breakdown',
        'choices',
        'outline-proposal',
        'outline-saved',
        'branch',
      ].includes(x.type),
    )
    if (!items.length) el('small', '저장된 변경 이력이 없습니다.', box)
    const seen = new Set()
    for (const item of items) {
      if (!item.groups && !item.pages && seen.has(item.brief)) continue
      if (!item.groups && !item.pages) seen.add(item.brief)
      const details = el('details', '', box)
      el(
        'summary',
        new Date(item.at).toLocaleString() +
          ' · ' +
          {
            'outline-proposal': 'AI 페이지 구성 초안',
            'outline-saved': '저장한 페이지 구성',
            branch: 'AI 세분화 · ' + item.parent,
            breakdown: 'AI 제안',
            choices: '상세 조건 선택',
            saved: '저장한 내용',
            original: '변경 전 원문',
          }[item.type],
        details,
      )
      for (const page of item.pages || []) {
        el('h4', page.title + ' · ' + page.path, details)
        const show = (items, parent) => {
          const list = el('ul', '', parent)
          for (const i of items) {
            const row = el('li', i.statement + ' → ' + i.expected, list)
            if (i.children.length) show(i.children, row)
          }
        }
        show(page.items, details)
      }
      for (const g of item.groups || []) {
        el('h4', g.title, details)
        const source = item.sources?.find((s) => s.id === g.source)
        el(
          'small',
          '출처 · ' + (source ? source.source + ' · ' + source.text : g.source),
          details,
        )
        for (const i of g.items)
          el(
            'p',
            (item.type === 'choices'
              ? i.selected
                ? '채택 · '
                : '제외 · '
              : '') +
              i.statement +
              ' → ' +
              i.expected,
            details,
          )
      }
      for (const ref of item.plans || []) {
        if (!ref.digest) continue
        const name = ref.name
          .split('/')
          .pop()
          .replace(/^[a-f0-9]{8}-/, '')
        const open = el('button', name, details)
        open.onclick = () =>
          task(async () => {
            const type = {
              png: 'image/png',
              jpg: 'image/jpeg',
              jpeg: 'image/jpeg',
              webp: 'image/webp',
            }[name.split('.').pop().toLowerCase()]
            preview(
              name,
              type,
              (await api('evidence', { digest: ref.digest })).content,
            )
          })
      }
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
            pre.textContent = source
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
    if (dirty) throw Error('먼저 요구사항을 저장하세요.')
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
    $('groupRows').inert = true
    $('outline').inert = true
    $('next').hidden = false
    $('next').textContent =
      data.nodes.filter((p) => p.qa).length > 1
        ? '저장 후 전체 시작'
        : '저장 후 시작'
    listFiles()
    numbers()
    planLabel()
    status('저장되지 않은 변경 사항 · 설정값은 검증 후 갱신됩니다.')
  }
  window.onbeforeunload = (e) => {
    if (dirty || groupDirty || outlineDirty || editingItem) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  const discard = () =>
    !(dirty || groupDirty || outlineDirty) ||
    confirm('저장하지 않은 수정 내용을 버릴까요?')
  function form(settings) {
    $('form').replaceChildren()
    for (const [key, title, list] of [
      ['loading', '로딩 방식', ['auto', 'skeleton', 'spinner', 'previous']],

      ['model', '모델'],
      ['cliTimeoutMinutes', 'CLI 시간 제한(분)'],
      ['reasoning', '추론 강도', ['minimal', 'low', 'medium', 'high', 'xhigh']],
      ['strategy', '전략', ['economy', 'balanced', 'quality', 'custom']],
    ]) {
      if (key === 'reasoning' && !['codex', 'claude'].includes(settings.agent))
        continue
      if (key === 'reasoning' && settings.agent === 'claude')
        list.splice(0, list.length, 'low', 'medium', 'high')
      const label = el('label', title, $('form'))
      const field = el(list ? 'select' : 'input', '', label)
      if (list)
        for (const opt of new Set([...list, settings[key]]))
          el('option', opt, field)
      if (key === 'cliTimeoutMinutes') {
        field.type = 'number'
        field.id = 'cliTimeoutMinutes'
        field.min = '0'
        field.max = '10080'
        field.required = true
        field.setAttribute('aria-describedby', 'cliLimitHint')
        el(
          'small',
          '0은 무제한입니다. CLI 호출마다 적용됩니다.',
          $('form'),
        ).id = 'cliLimitHint'
      }
      field.value = settings[key]
      field.onchange = () =>
        task(async () => {
          if (!field.reportValidity()) return
          if (key === 'cliTimeoutMinutes')
            field.value = String(field.valueAsNumber)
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
    p.setAttribute(
      'aria-label',
      box.id === 'progressBar' ? '구현 진행률' : '검사 통과율',
    )
    p.max = total
    p.value = count
  }
  let editingItem
  const pane = $('singleEdit')
  function editItem(item) {
    if (busy || editingItem || groupDirty || outlineDirty || dirty)
      return status('먼저 작성 중인 내용을 저장하세요.', true)
    const marker = document.createComment('request')
    request.before(marker)
    editingItem = {
      marker,
      item,
      value: request.value,
      input: request.oninput,
      hidden: request.hidden,
      statement: item.text,
      expected: item.expected || '',
      key: 'statement',
      focus: document.activeElement,
    }
    request.oninput = () => {
      editingItem[editingItem.key] = request.value
      $('itemError').textContent = ''
    }
    $('togglePages').inert = true
    if ($('work').classList.contains('composeMore')) $('composeMore').click()
    $('itemTitle').textContent = item.text
    $('itemComposer').append(request)
    request.hidden = false
    pane.hidden = false
    for (const child of pane.parentElement.children)
      if (child !== pane && !child.inert) {
        child.inert = true
        child.dataset.itemLocked = 'true'
      }
    for (const control of [document.querySelector('nav'), $('next')])
      control.inert = true
    switchField('statement')
    pane.scrollIntoView({ block: 'start' })
  }
  function switchField(key) {
    editingItem.key = key
    request.value = editingItem[key]
    request.setAttribute(
      'aria-label',
      key === 'statement' ? '요구사항 수정' : '완료 조건 수정',
    )
    for (const button of pane.querySelectorAll('[data-field]'))
      button.setAttribute('aria-pressed', String(button.dataset.field === key))
    autoResize(request)
    request.focus({ preventScroll: true })
    request.select()
  }
  for (const button of pane.querySelectorAll('[data-field]'))
    button.onclick = () => switchField(button.dataset.field)
  function endItemEdit() {
    const current = editingItem
    if (!current) return
    editingItem = null
    current.marker.replaceWith(request)
    request.removeAttribute('aria-label')
    request.hidden = current.hidden
    request.oninput = current.input
    request.value = current.value
    pane.hidden = true
    for (const child of document.querySelectorAll('[data-item-locked]')) {
      child.inert = false
      delete child.dataset.itemLocked
    }
    for (const control of [document.querySelector('nav'), $('next')])
      control.inert = false
    $('togglePages').inert = false
    refreshComposer()
    current.focus?.focus()
  }
  bind('cancelItem', async () => endItemEdit())
  bind('saveItem', () => saveEditedItem(false))
  bind('rerunItem', () => saveEditedItem(true))
  async function saveEditedItem(run) {
    if (run && !confirm(warnRun() + ' 수정한 항목 하나만 구현하고 검증할까요?'))
      return
    const { item, statement, expected } = editingItem
    pane.inert = true
    try {
      const fresh = await api('editRequirement', {
        item: item.id,
        statement,
        expected,
      })
      endItemEdit()
      await render(fresh)
      if (run) {
        if (!n.verification.items.some((i) => i.id === item.id))
          throw Error(
            '수정한 항목의 ID가 달라졌습니다. 실행 범위를 확인하세요.',
          )
        status('선택한 요구사항만 구현하고 검증하는 중…')
        await render(
          await api('selection', {
            execute: true,
            ids: [item.id],
            mode: 'implement',
          }),
        )
        status('선택한 항목의 실행 기록과 검증 결과를 확인하세요.')
        return
      }
      $('reqDetail').scrollIntoView({ block: 'nearest' })
      status(
        '선택한 요구사항을 저장했습니다. 변경 이력에서 이전 내용을 볼 수 있습니다.',
      )
    } catch (e) {
      $('itemError').textContent = e.message
      throw e
    } finally {
      pane.inert = false
    }
  }
  const complete = (i) =>
    !i.stale && (i.implementation === 'implemented' || i.approved)
  function entryHint() {
    const host = $('featureEntry')
    if (!host || !qaMode) return
    const entry = qaMode.entry
    host.replaceChildren()
    if (!entry) return
    const label = entry.label
      ? (entry.example ? '예시 데이터 · ' : '') + entry.label
      : entry.unbuilt
        ? '구현 대기 · 현재 페이지를 표시합니다.'
        : '연결된 상태가 없어 기본 페이지를 표시합니다.'
    el('span', label, host)
    if (entry.unbuilt) return
    const b = el(
      'button',
      entry.label ? '처음부터 보기' : 'AI로 화면 연결',
      host,
    )
    b.id = 'featureAction'
    b.onclick = () =>
      task(async () => {
        if (entry.label) return showLive()
        if (
          !confirm(
            n.settings.agent +
              '에 이 페이지의 코드와 요구사항을 보내 항목별 진입 화면을 연결합니다. CLI 사용 비용이 발생할 수 있습니다.',
          )
        )
          return
        b.disabled = true
        try {
          status('현재 구현에서 진입 화면을 찾고 있습니다…')
          const { count } = await api('planFeatures', { execute: true })
          await showLive()
          status(
            count +
              '개 항목의 진입 화면을 연결했습니다.' +
              (qaMode.entry?.label ? '' : ' 이 항목은 직접 이동해 주세요.'),
          )
        } finally {
          b.disabled = false
        }
      })
  }
  function syncQA() {
    const item =
      qaMode && n.verification.items.find((i) => i.id === qaMode.item)
    $('work').classList.toggle('itemDetail', !!item)
    const verifying = !!(item && qaMode.verify)
    $('work').classList.toggle('verifying', verifying)
    $('modeToggle').hidden =
      $('qa').hidden ||
      !!n.outlineDraft ||
      !n.verification?.items.some((i) => i.origin === 'outline')
    $('modeToggle').setAttribute('aria-pressed', String(verifying))
    $('modeToggle').textContent = verifying ? '구현 모드' : '검증 모드'
    if (item) $('headline').textContent = verifying ? '검증 모드' : '기능 상세'
    $('reqBack').hidden = $('qaTarget').hidden = !item
    $('deleteRequirement').hidden = item?.origin !== 'outline'
    const panel = $('qaDecision')
    panel.hidden = true
    $('featureInfo').append(panel)
    if (!item) {
      $('qaTarget').replaceChildren()
      $('qaDecision').replaceChildren()
      return
    }
    $('qaFile').textContent = item.text + ' · v' + (item.version || 1)
    const host = $('qaTarget')
    host.replaceChildren()
    mountReview({ el, api, task, render, host, item, n, qaMode, syncQA })
    if (verifying && qaMode.kind === '디자인') return
    const checks = (item.testRows || []).filter(
      (c) =>
        !qaMode.kind ||
        qaMode.kind === '전체' ||
        c.kinds?.includes(qaMode.kind),
    )
    if (!verifying) {
      el('span', item.expected || item.text, host)
      el('section', '', host).id = 'featureEntry'
      entryHint()
      const edit = el('button', '수정', host)
      edit.id = 'editRequirement'
      edit.onclick = () => editItem(item)
      return
    }
    const actions = el('section', '', host)
    actions.id = 'testActions'
    const group = el('div', '', host)
    const passed = checks.filter((c) => c.status === 'pass').length
    el(
      'strong',
      checks.length
        ? '테스트 ' + passed + '/' + checks.length + ' 통과'
        : '테스트할 동작과 기대 결과를 입력하세요.',
      actions,
    )
    const selected = new Set(
      checks
        .filter((c) => c.steps?.length && c.status !== 'pass')
        .map((c) => c.key),
    )
    const run = (mode) =>
      task(async () => {
        const repair = mode === 'fix'
        if (
          repair &&
          !confirm(warnRun() + ' 이 기능을 수정하고 다시 테스트할까요?')
        )
          return
        const note = repair
          ? '기능을 수정하고 다시 테스트하고 있습니다…'
          : '테스트를 실행하고 있습니다…'
        status(note)
        $('feedbackStatus').textContent = note
        try {
          await render(
            await api('selection', {
              execute: true,
              mode,
              ids: [item.id],
              ...(!repair
                ? { testKeys: [...selected], testToken: item.token }
                : {}),
            }),
          )
          status('테스트 결과를 저장했습니다.')
        } finally {
          if ($('feedbackStatus').textContent === note)
            $('feedbackStatus').textContent = ''
        }
      })
    if (checks.some((c) => c.status === 'fail' && c.result?.by === 'browser')) {
      const fix = el('button', '실패한 테스트에 맞게 수정', actions)
      fix.id = 'repairTests'
      fix.onclick = () => run('fix')
    }
    const runAll = el('button', '', actions)
    runAll.className = 'primary'
    runAll.id = 'runTests'
    runAll.title =
      '체크한 테스트만 실행합니다. 통과한 테스트도 다시 선택할 수 있습니다.'
    const refresh = () => {
      runAll.disabled = !selected.size
      runAll.textContent = selected.size
        ? '테스트하기 · ' + selected.size + '개'
        : checks.length && passed === checks.length
          ? '모두 통과'
          : '테스트 선택'
    }
    refresh()
    runAll.onclick = () => run('verify')
    for (const check of checks) {
      const labels = {
        pass: '통과',
        fail: '실패',
        pending: '대기',
        manual: '조건 보완 필요',
        stale: '재검사',
        blocked: '실행 불가',
      }
      const line = el('div', '', group)
      line.className = 'testLine'
      const box = el('input', '', line)
      box.type = 'checkbox'
      box.checked = selected.has(check.key)
      box.disabled = !check.steps?.length
      box.setAttribute('aria-label', check.title + ' 테스트 선택')
      box.title = box.disabled
        ? '실행 코드가 없는 이전 수동 확인 기록입니다.'
        : runAll.title
      box.onchange = () => {
        if (box.checked) selected.add(check.key)
        else selected.delete(check.key)
        refresh()
      }
      const btn = el('button', '', line)
      btn.className = 'qaChild'
      btn.dataset.status = check.status
      btn.dataset.kind = check.builtIn ? 'built-in' : 'required'
      el('span', labels[check.status] || '대기', btn)
      el('span', check.title, btn)
      btn.setAttribute('aria-expanded', 'false')
      btn.setAttribute('aria-controls', 'qaDecision')
      btn.dataset.case = check.key
      btn.onclick = () => {
        if (!panel.hidden && panel.previousElementSibling === btn) {
          panel.hidden = true
          btn.setAttribute('aria-expanded', 'false')
          return
        }
        task(() => selectCheck(item, check))
      }
    }
  }
  bind('modeToggle', async () => {
    const candidates = n.verification.items.filter(
      (i) => i.origin === 'outline',
    )
    const target =
      candidates.find((i) => i.id === qaMode?.item) ||
      candidates.find((i) => i.testRows?.length) ||
      candidates[0]
    if (!target) return
    qaMode = { item: target.id, verify: !qaMode?.verify }
    await selectCheck(target)
  })
  bind('reqBack', async () => {
    qaMode = null
    await render(data)
  })
  bind('deleteRequirement', async () => {
    if (
      !qaMode ||
      !confirm(
        '이 요구사항과 하위 항목을 삭제할까요? 이전 기록과 구현 파일은 유지됩니다.',
      )
    )
      return
    const state = await api('deleteRequirement', {
      item: qaMode.item,
      confirmed: true,
    })
    qaMode = null
    await render(state)
    status('요구사항을 삭제했습니다. 변경 이력에 이전 트리가 남습니다.')
  })
  async function selectCheck(item, check) {
    if (!check) {
      qaMode = { item: item.id, verify: !!qaMode?.verify, kind: qaMode?.kind }
      document.body.classList.remove('showPages')
      $('togglePages').setAttribute('aria-expanded', 'false')
      $('brief').open = false
      $('qaTools').open = false
      await render(data)
      $('work').scrollTop = 0
      $('featureInfo').scrollTop = 0
      return
    }
    if (!qaMode?.verify) return
    for (const row of $('qaTarget').querySelectorAll('.qaChild'))
      row.setAttribute('aria-expanded', 'false')
    const panel = $('qaDecision')
    panel.hidden = false
    panel.replaceChildren()
    const trigger = Array.from($('qaTarget').querySelectorAll('.qaChild')).find(
      (b) => b.dataset.case === check.key,
    )
    if (trigger) {
      trigger.after(panel)
      trigger.setAttribute('aria-expanded', 'true')
    }
    requestAnimationFrame(() => panel.scrollIntoView({ block: 'nearest' }))
    if (['fail', 'blocked'].includes(check.status)) {
      const reason = check.result?.reason || ''
      const missing = check.steps.find(
        ([op, label]) =>
          ['show', 'appears'].includes(op) &&
          reason.includes(JSON.stringify([op, label])),
      )
      const text = reason.includes('HTTP 404')
        ? '연결된 페이지를 찾지 못했습니다.'
        : reason.includes('Timeout')
          ? missing
            ? '화면에 “' + missing[1] + '” 문구가 표시되지 않았습니다.'
            : '제한 시간 안에 해당 화면 요소를 확인하지 못했습니다.'
          : reason || '기대 동작을 확인하지 못했습니다.'
      el('p', text, panel)
    } else if (check.status === 'stale')
      el('p', '변경된 내용으로 다시 확인해 주세요.', panel)
    const details = el('details', '', panel)
    el('summary', '검사 기록', details)
    if (check.message) el('p', check.message, details)
    if (check.steps.length)
      el('pre', JSON.stringify(check.steps, null, 2), details)
    if (check.result) {
      el(
        'p',
        (check.status === 'stale' ? '이전 버전 · ' : '') +
          (check.result.by === 'browser' ? 'Chrome 검사' : '직접 판정') +
          (check.result.at
            ? ' · ' + new Date(check.result.at).toLocaleString()
            : '') +
          (check.result.reason ? ' · ' + check.result.reason : ''),
        details,
      )
      if (check.result.image) {
        const img = el('img', '', details)
        img.alt = '검사 화면'
        img.src =
          'data:image/png;base64,' +
          (await api('evidence', { digest: check.result.image })).content
      }
    } else el('p', '아직 실행한 기록이 없습니다.', details)
  }
  const drawTree = mountTree({
    filterTree,
    getQa,
    selectQa: selectFeature,
    runCase: (item, c) => task(() => selectCheck(item, c)),
    $,
    el,
    api,
    task,
    requirementTree,
    diffVersions,
    drawVersionHistory,
    preview,
    toggleMode: () => {
      if (!request.checkValidity()) return request.reportValidity()
      advanced = !advanced
      controls()
      $('reqDetail').scrollIntoView({ block: 'nearest' })
    },
    editItem,
    edit: (raw) => {
      if (!raw && (dirty || groupDirty))
        return status('먼저 편집한 요청을 저장하세요.', true)
      if (raw && outlineDirty)
        return status('먼저 편집한 구성을 저장하세요.', true)
      if (!raw && !n.outline && !n.outlineDraft && !outlineDirty) {
        const entries = n.sources.filter(
          (s) => s.origin === 'user' && s.text.length <= 500,
        )
        const items = entries
          .slice(0, 100)
          .map((s) => ({ statement: s.text, expected: '', children: [] }))
        if (!items.length)
          items.push({ statement: '', expected: '', children: [] })
        drawOutline(false, {
          title: n.fields.title?.[0] || n.id,
          path: n.fields.path[0],
          items,
        })
      }
      const panel = $(raw ? 'brief' : 'outline')
      panel.open = true
      panel.scrollIntoView({ block: 'start' })
      panel
        .querySelector('input[aria-label="요구사항"],textarea:not([hidden])')
        ?.focus({ preventScroll: true })
    },
    requestChange: (item) => {
      const target = $('qa').hidden ? request : $('requestText')
      if (target !== request) $('brief').open = false
      if (target === request) {
        $('brief').open = true
        advanced = false
        controls()
      }
      const prefix = '[' + item.text + '] '
      if (!target.value.endsWith(prefix)) {
        target.value =
          (target.value.trimEnd() ? target.value.trimEnd() + '\n' : '') + prefix
        target.dispatchEvent(new Event('input'))
      }
      target.focus()
      target.scrollIntoView({ block: 'center' })
    },
  })
  const refreshSkills = mountSkills({ $, api, render, task })
  const drawRegister = setupRegister({
    $,
    el,
    api,
    task,
    render: async (state, id) => {
      await render(state, id)
      if (id && n.qa && $('reviewPanel').hidden) openChecks()
    },
    status,
    discard,
  })
  const atlas = makeMap($('atlas'), {
    zoomAt,
    fit,
    mapInput,
    save: (change) => api('layout', change),
    picture: async (page, v, design) => {
      const node = data.nodes.find((x) => x.id === page.id)
      return (
        await api('picture', {
          id: node.id,
          rev: node.rev,
          variant: v.variant,
          design: design ? v.variant : undefined,
        })
      ).url
    },
    act: (action, page, v, item, element) =>
      task(async () => {
        if (page.id !== n.id) {
          if (!discard()) return
          await render(await api('state'), page.id)
          if (n.id !== page.id) throw Error('화면이 변경되었습니다.')
        }
        if (
          item &&
          !n.verification.items.some(
            (i) => i.id === item.id && i.version === item.version,
          )
        )
          throw Error('요구사항이 변경되었습니다.')
        if (action === 'verify' || action === 'review') {
          if (
            action === 'review' &&
            !confirm(
              '현재 요구사항을 다시 검사하고 Codex CLI에 명세, 코드, 첨부 자료와 검증 화면 최대 8장을 전달합니다. 비용이 발생할 수 있습니다. 검수할까요?',
            )
          )
            return
          status(
            action === 'review'
              ? '기능을 검사하고 AI 검수 의견을 받고 있습니다…'
              : '선택한 요구사항을 검증하고 있습니다…',
          )
          await render(
            await api('selection', {
              mode: action,
              ids: [item.id],
              execute: true,
            }),
          )
          status(
            action === 'review'
              ? 'AI 검수 기록을 확인하세요.'
              : '검증 결과를 기록했습니다.',
          )
        } else if (action === 'proof') {
          openChecks()
          drawRegister(data, n, false, true)
          $('requirementsProgress').open = true
          const row = Array.from(document.querySelectorAll('.reqItem')).find(
            (e) => e.dataset.item === item.id,
          )
          if (row) {
            row.querySelector('details').open = true
            row.scrollIntoView({ block: 'center' })
          }
        } else {
          if (page.ready && $('design').value !== v.variant) {
            $('design').value = v.variant
            await showQA()
          }
          if (action === 'request') {
            if ($('qa').hidden) {
              $('brief').open = true
              advanced = false
              controls()
            }
            const target = $('qa').hidden ? request : $('requestText')
            if (target !== request) $('brief').open = false
            const prefix =
              '[' +
              page.path +
              (element ? ' · ' + (element.label || element.tag) : '') +
              '] '
            if (!target.value.endsWith(prefix)) {
              target.value =
                (target.value.trimEnd() ? target.value.trimEnd() + '\n' : '') +
                prefix
              target.dispatchEvent(new Event('input'))
            }
            target.focus()
            target.scrollIntoView({ block: 'center' })
          } else if (page.ready) {
            previewing = true
            $('qa').hidden = false
            $('qaTools').open = true
            await showQA()
            showCapture()
            $('qa').scrollIntoView({ block: 'start' })
          } else {
            $('brief').open = true
            $('brief').scrollIntoView()
            status('아직 구현 결과가 없습니다. 요구사항을 확인하세요.')
          }
        }
      }),
  })
  function showStorage(s) {
    if (!s) return
    const size =
      s.bytes >= 1073741824
        ? (s.bytes / 1073741824).toFixed(2) + ' GB'
        : (s.bytes / 1048576).toFixed(1) + ' MB'
    $('historyLimit').value = String(s.limitMB)
    $('historyUsage').textContent =
      '버전과 검증 기록 ' + size + ' 사용 · 자동 삭제 없이 모두 보관합니다.'
    $('historyWarning').hidden = !s.warning
    $('historyWarning').textContent = s.warning
      ? '저장 기록이 ' +
        size +
        ' · 페이지당 최대 ' +
        s.versions +
        '개 버전입니다. 프로젝트 설정에서 보존할 기록을 확인하세요.'
      : ''
  }
  $('historyLimit').onchange = () =>
    task(async () => {
      try {
        data.historyStorage = await api('historyLimit', {
          limitMB: Number($('historyLimit').value),
        })
      } finally {
        showStorage(data.historyStorage)
      }
    })
  async function render(state, id = n?.id) {
    if (editingItem) return
    $('planState').hidden = true
    const wasRunning = data?.flow.phase === 'running'
    data = state
    showStorage(data.historyStorage)
    const prev = n
    n = data.nodes.find((x) => x.id === id) ?? data.nodes[0]
    const changed = prev?.id !== n.id
    if (changed) {
      previewing = false
      $('historyFilter').value = 'all'
      $('reviewPanel').hidden = true
      $('showChecks').setAttribute('aria-expanded', 'false')
      $('qaTools').open = false
      $('proof').open = false
      $('work').scrollTop = 0
    }
    if (prev?.id !== n.id) {
      $('design').replaceChildren()
      image('designImage', null)
      solo()
    }
    const pages = data.nodes.filter((x) => x.qa)
    const count = pages.reduce((s, x) => s + x.qa.count, 0),
      total = pages.reduce((s, x) => s + x.qa.checks.length, 0)
    const passed = pages.reduce((sum, x) => sum + x.verification.passed, 0)
    const conditions = pages.reduce((sum, x) => sum + x.verification.total, 0)
    $('reqTotal').textContent = conditions
      ? '요구사항 검증 ' +
        Math.floor((passed * 100) / conditions) +
        '% (' +
        passed +
        '/' +
        conditions +
        ')'
      : ''
    $('total').textContent = total
      ? '검사 전체 ' +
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
      const name = item.qa
        ? item.fields.title?.[0] || item.id
        : item.id === 'project'
          ? '프로젝트 설정'
          : item.file
      const row = el('div', name, button)
      button.title = item.file
      if (item.qa) {
        el('small', item.fields.path[0], button)
        el(
          'span',
          data.flow.current === item.id
            ? '구현 중'
            : item.implemented
              ? '결과 있음'
              : item.qa.checks[0].pass
                ? '준비됨'
                : '작성 중',
          row,
        )
        if (item.verification.total)
          meter(button, item.verification.passed, item.verification.total)
      }
      button.onclick = () =>
        task(async () => {
          if (discard()) await render(await api('state'), item.id)
        })
    }
    $('version').value = ''
    goalChanged = false
    if (changed) $('projectOptions').open = false
    fillGoal(data.nodes[0].settings)
    text.value = n.text
    pending.clear()
    dirty = false
    groupDirty = false
    outlineDirty = false
    numbers()
    $('file').textContent = n.file
    $('qaFile').textContent = n.qa
      ? n.fields.title?.[0] || n.id
      : n.id === 'project'
        ? '프로젝트 설정'
        : n.file
    $('urlPath').textContent = n.qa ? n.fields.path[0] : ''
    $('saveOrganize').hidden = !n.qa
    $('add').disabled = data.flow.phase === 'running'
    $('add').hidden = !!n.existing
    const ready = !!n.qa?.checks[1].pass
    const running = data.flow.phase === 'running'
    const built =
      ready &&
      (n.implemented ||
        n.existing ||
        data.usage.some((r) => r.id === n.id && r.applied))
    const result = ready && !running && (built || previewing)
    if (
      changed ||
      !result ||
      n.outlineDraft ||
      !n.verification?.items.some((i) => i.id === qaMode?.item)
    )
      qaMode = null
    $('work').classList.toggle('itemDetail', !!qaMode)
    $('qa').hidden = !result
    $('work').classList.toggle('hasApp', !!result)
    if (!result && $('work').classList.contains('composeMore'))
      $('composeMore').click()
    $('browserOpen').hidden = $('showHistory').hidden = !result
    $('tryApp').hidden = !ready || running
    $('tryApp').textContent = result
      ? '캡처에서 위치 지정'
      : '기본 화면 미리보기'
    $('showChecks').hidden = $('editPage').hidden = !n.qa
    $('showChecks').disabled = $('editPage').disabled = running
    if (n.qa)
      $('qaCount').textContent =
        '검증 ' + n.verification.passed + '/' + n.verification.total
    $('live').hidden = true
    if (!result) $('live').removeAttribute('src')
    $('frames').hidden = false
    $('changes').hidden = !data.drift.length
    $('changes').textContent = '변경 파일 ' + data.drift.length + '개'
    $('accept').hidden =
      !data.drift.length || !!data.errors.length || !!data.pending.length
    if (
      changed ||
      wasRunning ||
      !ready ||
      (!prev?.implemented && n.implemented)
    )
      $('brief').open = !running && ((compose && !prev) || !result)
    if (running) $('brief').open = false
    $('workProgress').hidden = !running || !n.qa
    if (running && n.qa) {
      const list = $('workProgress')
      list.replaceChildren()
      el('b', data.flow.stage || '구현 준비 중', list)
      for (const item of n.verification.items)
        el(
          'p',
          (item.status === 'pass'
            ? '✓ '
            : item.status === 'fail'
              ? '확인 필요 · '
              : '○ ') + item.text,
          list,
        )
    }
    $('external').hidden = true
    $('project').textContent = data.nodes[0].fields.heading?.[0] || '프로젝트'
    const kind = $('output').selectedOptions[0]
    $('framework').textContent =
      kind.textContent + ' · ' + data.nodes[0].settings.framework
    $('framework').title = data.nodes[0].settings.purpose || kind.dataset.hint
    $('prototype').hidden = !kind.dataset.prototype
    $('prototype').textContent = kind.dataset.hint
    $('mcp').hidden = $('recordsPanel').hidden = n.id !== 'project'
    if (n.id === 'project')
      mountRecords({
        panel: $('recordsPanel'),
        data,
        el,
        api,
        task,
        showStorage,
      })
    $('monkeyCount').textContent = n.settings.monkeyCount
    const f = data.flow
    const done = pages.filter((p) => p.implemented).length
    $('progressLabel').textContent =
      '결과 있음 ' + done + ' / ' + pages.length + ' 페이지'
    $('progressBar').replaceChildren()
    if (pages.length) meter($('progressBar'), done, pages.length)
    $('atlas').hidden = !n.qa
    if (!$('atlas').hidden) atlas.update(data.scene, n.id)
    drawOutline(changed)
    drawGroups(changed)
    drawRegister(data, n, changed)
    refreshSkills(data, n)
    $('headline').textContent = {
      ready: '구현 준비 완료',
      blocked: '요구사항 확인 필요',
      running:
        '구현 중 · ' + (f.current || '') + (f.stage ? ' · ' + f.stage : ''),
      paused: '일시정지',
      qa: '검수 필요',
      done: '검수 완료',
    }[f.phase]
    $('headline').dataset.phase = f.phase
    $('next').textContent =
      {
        ready: '구현하기',
        blocked: '저장 후 시작',
        running: f.pausing ? '정지 대기 중' : '일시정지',
        paused: '이어서 구현',
      }[f.phase] || '구현하기'
    if (f.phase === 'ready' && f.queue.length > 1)
      $('next').textContent = '전체 구현 · ' + f.queue.length + '개'
    $('next').hidden = ['qa', 'done'].includes(f.phase)
    $('next').disabled = busy || !!f.pausing
    $('summary').textContent =
      f.reason ||
      (n.qa &&
      !n.outline &&
      !n.fields.requirements?.length &&
      !n.resources.length
        ? '글이나 링크를 입력하거나 파일을 첨부하세요.'
        : f.issues.join(' · '))
    const unresolved =
      n.verification?.items.filter(
        (i) => i.status !== 'pass' && !i.approved && !i.stale && i.reason,
      ) || []
    if (!running && unresolved.length && !$('summary').textContent) {
      const issue =
        unresolved.find((i) => i.status === 'blocked' || i.status === 'fail') ||
        unresolved[0]
      const v = n.verification
      $('summary').textContent = [
        '자동 검사 ' + v.passed + '/' + v.total + ' 통과',
        v.attempts ? '자동 수정 ' + v.attempts + '회' : '',
        issue.text.slice(0, 90) + ' · ' + issue.reason.slice(0, 220),
        v.reason,
      ]
        .filter(Boolean)
        .join(' · ')
    }
    $('summary').hidden = n.id === 'project' || !$('summary').textContent
    $('retryChecks').hidden =
      running ||
      !unresolved.length ||
      n.settings.mode !== 'auto' ||
      !unresolved.some((i) => i.origin !== 'design' && !i.manual)
    $('setupCli').hidden =
      running ||
      !n.qa ||
      n.settings.agent !== 'codex' ||
      ($('projectAgent').selectedOptions[0].dataset.installed === 'true' &&
        !/CLI|로그인/.test(
          [f.reason, ...unresolved.map((i) => i.reason)].join(' '),
        ))
    $('editing').disabled = f.phase === 'running'
    $('savedBriefs').hidden = true
    controls()
    planLabel()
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
          (Number.isFinite(r.durationMs)
            ? ' · ' + duration(Math.floor(r.durationMs / 1000))
            : '') +
          (r.applied
            ? ' · 반영'
            : ' · ' +
              ({
                cancelled: '사용자 중단',
                timeout: '시간 초과',
                interrupted: '프로세스 종료',
                overflow: '출력 한도 초과',
              }[r.failure] || '미반영')),
        $('history'),
      )
    if (
      n.id === 'project' &&
      data.errors.length === 1 &&
      data.errors[0] === 'routes Missing requirements: required'
    )
      status(
        '공통 규칙은 intent.md에 저장됩니다. 첫 기능은 페이지에서 요청하세요.',
      )
    else if (
      !advanced &&
      n.qa &&
      !n.text.trim() &&
      data.errors.length === 1 &&
      data.errors[0] === n.id + ' Missing requirements: required'
    )
      status('첫 요구사항을 입력하거나 파일을 첨부하세요.')
    else
      status(
        data.errors.join(' · ') ||
          (data.pending.length
            ? '구현 대기 ' + data.pending.length + '건'
            : data.drift.length
              ? '검토할 파일 ' + data.drift.length + '개'
              : '명세 검증 완료'),
        !!data.errors.length,
      )
    syncQA()
    if (result && !n.outlineDraft && qaMode?.verify) {
      $('live').removeAttribute('src')
      await evidence(n, '', n.qa)
    } else if (result && !n.outlineDraft) {
      await showQA()
      if ($('qaTools').open) showCapture()
      else await showLive()
    }
    refreshComposer()
  }
  let outlineDirty = false,
    outlinePages = []
  function automatic() {
    return (
      n?.qa &&
      !n.outlineDraft &&
      (!n.outline ||
        dirty ||
        n.sources.some((s) => !n.outline.sources.includes(s.id)))
    )
  }
  function planLabel() {
    if (!n?.qa) {
      $('implementPending').hidden = true
      $('work').classList.remove('reviewing', 'accepted')
      return
    }
    const proposing = !!n.outlineDraft
    const plan = automatic()
    $('work').classList.toggle('reviewing', proposing)
    $('work').classList.toggle('accepted', !!n.outline || !!qaMode)
    const pending = pendingItems()
    $('implementPending').hidden =
      !!qaMode?.verify ||
      proposing ||
      !pending.length ||
      data.flow.phase === 'running'
    $('implementPending').title = pending.length + '개 미완료 항목 구현'
    if ((n.outline || qaMode) && data.flow.phase !== 'running')
      $('next').hidden = true
    $('work').classList.toggle('hasResult', !$('qa').hidden)
    $('run').textContent = plan
      ? '보내기'
      : proposing
        ? '검토 계속하기'
        : '이 페이지 다시 구현'
    $('run').title = $('run').textContent + ' (Ctrl 또는 ⌘ + Enter)'
    if (data.flow.phase !== 'running') {
      if (plan && data.flow.phase !== 'paused') $('next').hidden = true
      if (proposing) $('next').hidden = true
      $('next').classList.toggle(
        'editorRun',
        !!$('brief').open && data.flow.phase !== 'paused',
      )
      if (proposing) $('headline').textContent = '구현 범위 확인'
    }
  }
  $('brief').ontoggle = () => {
    if (n) planLabel()
  }
  const warnRun = () =>
    n.settings.agent +
    '에 명세, 첨부 자료, 코드와 검증 화면을 전달합니다. 여러 기능이 한 항목으로 합쳐지면 한 번 더 정리할 수 있습니다. 구현과 검수, 재시도에 비용이 발생할 수 있습니다.'
  function pendingItems() {
    const pending = (n.verification?.items || []).filter(
      (i) => i.origin === 'outline' && !complete(i),
    )
    const additions = pending.filter((i) => n.pendingDetails?.includes(i.id))
    return additions.length ? additions : pending
  }
  bind('implementPending', async () => {
    if (!confirm(warnRun() + ' 미완료 항목을 구현할까요?')) return
    const items = pendingItems()
    const ids = items.map((i) => i.id)
    if (!ids.length) return
    $('implementPending').disabled = true
    try {
      if (
        data.flow.phase === 'paused' &&
        !n.implemented &&
        !data.usage.some((r) => r.id === n.id && r.applied)
      )
        return await advance()
      await render(
        await api('selection', { execute: true, mode: 'implement', ids }),
      )
    } finally {
      $('implementPending').disabled = false
    }
  })
  const selectedBranches = (items) =>
    items
      .filter((i) => i.included !== false)
      .map(({ included, ...i }) => ({
        ...i,
        key: i.key?.startsWith('draft-') ? undefined : i.key,
        children: selectedBranches(i.children || []),
      }))
  const selectedPages = () =>
    outlinePages
      .map((p) => ({ ...p, items: selectedBranches(p.items) }))
      .filter((p) => p.items.length)
  async function persistOutline(run, allPages = false) {
    const pages = n.outlineDraft ? selectedPages() : outlinePages
    if (n.outlineDraft && !pages.some((p) => p.path === n.fields.path[0]))
      throw Error('현재 페이지에서 구현할 조건을 한 개 이상 선택하세요.')
    if (run && pages.some((p) => !p.items.length))
      throw Error('구현할 조건을 한 개 이상 작성하세요.')
    $('outlineEditor').inert = true
    try {
      const fresh = await api('saveOutline', {
        pages,
        key: n.outlineDraft?.key || n.outline?.plan || n.rev,
        manual: !n.outline && !n.outlineDraft,
        execute: run,
        allPages,
      })
      await render(fresh)
      if (run && fresh.flow.phase === 'running') {
        $('brief').open = false
        $('outline').open = false
        status('구성을 저장했습니다. 페이지별 구현과 검증을 진행합니다.')
      } else if (run)
        status(
          '구성을 저장했습니다. ' +
            (fresh.flow.issues[0] || '구현 대기 상태를 확인하세요.'),
          true,
        )
      else status('페이지별 요구사항과 편집 기록을 저장했습니다.')
    } finally {
      $('outlineEditor').inert = false
    }
  }
  async function makePlan() {
    if (outlineDirty || groupDirty)
      throw Error('먼저 편집한 조건을 저장하세요.')
    if (dirty) await render(await api('save', { text: text.value }))
    $('editing').disabled = true
    $('planState').hidden = false
    $('planState').textContent = 'AI가 필요한 페이지와 기능을 나누고 있습니다…'
    $('planState').scrollIntoView({ block: 'nearest' })
    status($('planState').textContent)
    try {
      const fresh = await api('planPages', { execute: true })
      await render(fresh)
      if (!n.outlineDraft) throw Error('원본이 변경되어 다시 구성해야 합니다.')
      $('outline').open = true
      $('outline').scrollIntoView({ block: 'start' })
      const count = (items) =>
        items.reduce((sum, item) => sum + 1 + count(item.children || []), 0)
      const overview =
        outlinePages.length +
        '개 페이지 · ' +
        outlinePages.reduce((total, p) => total + count(p.items), 0) +
        '개 요구사항'
      $('brief').open = false
      status(overview + ' · 구현할 항목을 선택하세요.')
    } catch (err) {
      $('planState').textContent =
        '요구사항 정리를 완료하지 못했습니다. ' +
        err.message +
        ' 원문은 저장했습니다. 프로젝트의 CLI 설정을 확인하고 다시 시도하세요.'
      $('planState').hidden = false
      $('brief').open = true
      $('planState').scrollIntoView({ block: 'nearest' })
      throw err
    } finally {
      $('editing').disabled = data.flow.phase === 'running'
    }
  }
  bind('saveOutline', () => persistOutline(false))
  async function planRun() {
    if (confirm(warnRun() + ' 현재 구성대로 구현할까요?'))
      await persistOutline(true)
  }
  bind('runOutline', planRun)
  bind('cancelOutline', async () => {
    if (!discard()) return
    await render(data)
  })
  bind('dismissOutline', async () => {
    if (confirm('초안을 닫을까요? 저장 기록에서 다시 읽을 수 있습니다.'))
      await render(await api('dismissOutline', { key: n.outlineDraft.key }))
  })
  function drawOutline(changed, manual) {
    const reviewing = !!n.outlineDraft
    $('proposalDetail').hidden = $('reviewRail').hidden = !reviewing
    $('pageRail').classList.toggle('hasDraft', reviewing)
    const run = $('runOutline')
    if (reviewing) $('reviewActions').append(run)
    else $('saveOutline').after(run)
    const panel = $('outline'),
      box = $('outlineEditor')
    panel.hidden = !manual && !n.outline && !n.outlineDraft
    panel.inert = data.flow.phase === 'running'
    if (panel.hidden) return
    if (changed || n.outlineDraft) panel.open = !!n.outlineDraft
    $('dismissOutline').hidden = !n.outlineDraft
    $('saveOutline').hidden = !!n.outlineDraft
    $('cancelOutline').hidden = !!n.outlineDraft
    $('runOutline').textContent = n.outlineDraft ? '구현하기' : '저장 후 구현'
    if (n.outlineDraft) $('brief').open = false
    $('outlineHint').textContent = n.outlineDraft
      ? '구현할 항목만 선택하세요. 요구사항과 완료 조건을 직접 고칠 수 있습니다. 이미 요청한 항목은 유지됩니다.'
      : '이 페이지의 조건을 편집하세요. 삭제한 내용은 기록에 남고 저장 후 검증 대상에서 빠집니다.'
    if (manual)
      $('outlineHint').textContent =
        '각 조건에 확인할 결과를 적어 주세요. 원문은 보존됩니다.'
    outlinePages = structuredClone(
      n.outlineDraft?.pages || [manual || n.outline],
    )
    const locked = new Set()
    function lock(items) {
      for (const i of items || []) {
        locked.add(i.key)
        lock(i.children)
      }
    }
    lock(n.outline?.items)
    const update = () => {
      const count = (items) =>
        items.reduce((sum, i) => sum + 1 + count(i.children), 0)
      if (n.outlineDraft) {
        const pages = selectedPages()
        const amount =
          pages.reduce((total, p) => total + count(p.items), 0) - locked.size
        $('outlineTitle').textContent =
          '요구사항 검토 · ' + pages.length + '페이지 · ' + amount + '개 선택'
        $('runOutline').disabled =
          amount < 1 || !pages.some((p) => p.path === n.fields.path[0])
        $('outlineHint').textContent = !pages.some(
          (p) => p.path === n.fields.path[0],
        )
          ? '현재 페이지에서 한 항목 이상 선택하세요.'
          : amount < 1
            ? '새로 구현할 항목을 선택하세요.'
            : '선택한 항목만 구현합니다. 요구사항과 완료 조건을 직접 고칠 수 있습니다.' +
              (locked.size ? ' 기존 요청은 유지됩니다.' : '')
        return
      }
      $('runOutline').disabled = false
      $('outlineTitle').textContent =
        (n.outlineDraft
          ? '페이지 구성 초안 · ' + outlinePages.length + '페이지'
          : '기능과 요구사항') +
        ' · ' +
        outlinePages.reduce((s, p) => s + count(p.items), 0) +
        '개' +
        (outlineDirty ? ' · 편집 중' : '')
    }
    const change = (redraw = false) => {
      outlineDirty = true
      $('editing').disabled = true
      $('groupRows').inert = true
      if (redraw) draw()
      update()
      status('편집한 구성을 저장하면 QA 항목이 갱신됩니다.')
    }
    const draw = () => {
      box.replaceChildren()
      for (const page of outlinePages) {
        const section = el('article', '', box)
        const head = el('div', '', section)
        head.className = 'planHead'
        const title = el('input', '', head)
        title.value = page.title
        title.maxLength = 100
        title.setAttribute('aria-label', '페이지 이름')
        title.oninput = () => {
          page.title = title.value
          change()
        }
        if (
          page.path === n.fields.path[0] &&
          (!n.outlineDraft || page === anchor)
        )
          el('code', page.path, head)
        else {
          const path = el('input', '', head)
          path.value = page.path
          path.setAttribute('aria-label', '새 페이지 경로')
          path.oninput = () => {
            page.path = path.value
            change()
          }
          el('button', '페이지 제외', head).onclick = () => {
            if (!confirm('초안에서 이 페이지를 제외할까요?')) return
            outlinePages.splice(outlinePages.indexOf(page), 1)
            change(true)
          }
        }
        const split = (node) =>
          task(async () => {
            if (!node.statement.trim())
              throw Error('나눌 요구사항을 작성하세요.')
            if (
              !confirm(
                n.settings.agent +
                  '에 명세와 선택한 조건을 전송합니다. 비용이 발생할 수 있습니다. 세부 조건을 추가할까요?',
              )
            )
              return
            panel.inert = true
            status('선택한 요구사항을 세분화하는 중…')
            try {
              const result = await api('splitBranch', {
                execute: true,
                node,
                page: page.title,
              })
              node.children.push(...result.items)
              change(true)
            } finally {
              panel.inert = false
            }
          })
        if (n.outlineDraft) {
          const all = el('input', '', head)
          all.type = 'checkbox'
          all.className = 'pageCheck'
          all.setAttribute('aria-label', page.title + ' 전체 선택')
          head.prepend(all)
          const flat = (items) =>
            items.flatMap((i) => [i, ...flat(i.children || [])])
          const targets = flat(page.items).filter((i) => !locked.has(i.key))
          all.checked = targets.every((i) => i.included !== false)
          all.indeterminate =
            !all.checked && targets.some((i) => i.included !== false)
          all.disabled = !targets.length
          all.onchange = () => {
            for (const i of targets) i.included = all.checked
            change(true)
          }
        }
        drawBranches(section, page.items, {
          el,
          change,
          split,
          moveBranch,
          reviewing: !!n.outlineDraft,
          locked,
        })
        el('button', '＋ 요구사항 추가', section).onclick = () => {
          page.items.push({ statement: '', expected: '', children: [] })
          change(true)
        }
      }
    }
    const anchor = outlinePages.find((p) => p.path === n.fields.path[0])
    if (reviewing) {
      const excluded = new Set()
      const each = (items, fn) =>
        items.forEach((i) => {
          fn(i)
          each(i.children, fn)
        })
      const all = outlinePages.flatMap((p) => p.items)
      let index = 0
      each(all, (i) => (i.key ??= 'draft-' + index++))
      $('draftFields').hidden = true
      $('draftTitle').textContent = '구현할 범위를 확인하세요'
      $('draftHelp').textContent =
        '왼쪽에서 항목을 누르면 이름과 완료 조건을 수정할 수 있습니다.'
      $('closeDraft').onclick = () => $('dismissOutline').click()
      const change = () => {
        each(all, (i) => (i.included = !excluded.has(i.key)))
        update()
        $('railCount').textContent =
          '요구사항 · ' + (all.length ? index - excluded.size : 0) + '개 선택'
        outlineDirty = true
      }
      const open = (item, page) => {
        $('draftFields').hidden = false
        $('draftTitle').textContent = page.title
        $('draftHelp').textContent = locked.has(item.key)
          ? '이미 요청한 항목입니다.'
          : '편집한 내용은 구현하기를 누를 때 저장됩니다.'
        for (const [id, key] of [
          ['draftStatement', 'statement'],
          ['draftExpected', 'expected'],
        ]) {
          const field = $(id)
          field.value = item[key]
          field.readOnly = locked.has(item.key)
          field.oninput = () => {
            item[key] = field.value
            redraw()
            change()
          }
        }
        $('draftRemove').hidden = locked.has(item.key)
        $('draftRemove').onclick = () => {
          if (!confirm('초안에서 이 항목과 하위 조건을 삭제할까요?')) return
          each([item], (i) => excluded.add(i.key))
          const remove = (items) => {
            const j = items.indexOf(item)
            if (j >= 0) items.splice(j, 1)
            else items.forEach((c) => remove(c.children))
          }
          remove(page.items)
          $('draftFields').hidden = true
          redraw()
          change()
        }
        document.body.classList.remove('showPages')
        $('togglePages').setAttribute('aria-expanded', 'false')
      }
      const redraw = reviewRail({
        host: $('proposalTree'),
        pages: outlinePages,
        locked,
        excluded,
        change,
        open,
      })
      redraw()
      change()
      outlineDirty = false
      box.replaceChildren()
    } else {
      draw()
      update()
    }
    if (manual) change()
  }
  async function advance() {
    if (data.flow.phase === 'running') return render(await api('pause'))
    if (n.outlineDraft) {
      $('outline').open = true
      return $('outline').scrollIntoView({ block: 'start' })
    }
    if (!dirty && outlineDirty) return planRun()
    if (automatic() && data.flow.phase !== 'paused') return makePlan()
    if (dirty) await render(await api('save', { text: text.value }))
    const f = data.flow,
      pages = data.nodes.filter((p) => p.qa)
    if (f.phase === 'blocked') {
      const issue = f.issues[0] || ''
      const problem = data.nodes.find(
        (p) => issue.startsWith(p.file) || issue.startsWith(p.id + ' '),
      )
      if (problem) await render(data, problem.id)
      $('brief').open = true
      status(issue || '요구사항을 확인하세요.', true)
      return
    }
    if (['qa', 'done'].includes(f.phase)) return
    const plan = f.queue.map((id) => {
      const p = pages.find((x) => x.id === id)
      return (
        p.file +
        ' · ' +
        p.settings.agent +
        ' / ' +
        p.settings.model +
        ' · 자동 수정 최대 ' +
        (p.settings.autoRepair && p.settings.mode === 'auto'
          ? p.settings.maxRepairAttempts
          : 0) +
        '회'
      )
    })
    if (
      confirm(
        plan.join('\n') +
          '\n\n명세, 첨부 자료와 코드를 제공자에 전송합니다. Codex에는 검증 캡처도 전달합니다. 계획, 구현, 독립 검수와 재시도마다 비용이 발생할 수 있습니다. 시작할까요?',
      )
    )
      await render(await api('start', { execute: true }))
  }
  let groupDirty = false
  function drawGroups(changed) {
    const panel = $('breakdown')
    panel.hidden = !n.qa || !n.checklist.length
    if (changed) panel.open = !!n.proposal
    if (panel.hidden) return
    bind('cancelGroups', async () => {
      groupDirty = false
      $('editing').disabled = data.flow.phase === 'running'
      drawGroups(false)
      $('outline').inert = false
      status('저장한 선택으로 돌아왔습니다.')
    })
    const groups = structuredClone(n.checklist)
    const box = $('groupRows')
    box.inert = false
    box.replaceChildren()
    const total = groups.flatMap((g) => g.items)
    const update = () => {
      const count = total.filter((i) => i.selected).length
      $('checklistTitle').textContent =
        '상세 요구사항 · ' +
        groups.length +
        '개 주제  /  ' +
        count +
        '개 선택 · 전체 ' +
        total.length +
        '개' +
        (n.proposal ? '  ·  AI 제안' : '')
      $('applyGroups').textContent = '선택 저장 · ' + count + '개'
    }
    const edit = () => {
      groupDirty = true
      $('outline').inert = true
      $('editing').disabled = true
      update()
      status('선택을 저장하면 구현과 QA에 반영됩니다.')
    }
    for (const g of groups) {
      const group = el('article', '', box)
      const heading = el('div', '', group)
      const all = el('input', '', heading)
      all.type = 'checkbox'
      all.setAttribute('aria-label', g.title + ' 전체 선택')
      const title = el('input', '', heading)
      title.setAttribute('aria-label', '큰 요구사항')
      title.value = g.title
      title.maxLength = 150
      title.oninput = () => {
        g.title = title.value
        edit()
      }
      const tally = el('b', '', heading)
      const source = n.sources.find((s) => s.id === g.source)
      const origin = source
        ? source.origin === 'design'
          ? '시안 · ' +
            source.source
              .split('/')
              .pop()
              .replace(/^[a-f0-9]{8}-/, '')
          : source.origin === 'plan'
            ? source.source
                .split('/')
                .pop()
                .replace(/^[a-f0-9]{8}-/, '') +
              ' · ' +
              source.text
            : source.text
        : g.source + ' · 원본 연결 확인 필요'
      el('small', '출처　' + origin, group)
      const checks = []
      const refresh = () => {
        const count = g.items.filter((i) => i.selected).length
        all.indeterminate = count > 0 && count < g.items.length
        all.checked = count === g.items.length
        tally.textContent = count + ' / ' + g.items.length
      }
      all.onchange = () => {
        checks.forEach(
          (c, i) => (g.items[i].selected = c.checked = all.checked),
        )
        refresh()
        edit()
      }
      for (const item of g.items) {
        const row = el('div', '', group)
        row.className = 'condition'
        const check = el('input', '', row)
        check.type = 'checkbox'
        check.checked = item.selected
        check.setAttribute('aria-label', item.statement + ' 채택')
        checks.push(check)
        check.onchange = () => {
          item.selected = check.checked
          refresh()
          edit()
        }
        const fields = el('div', '', row)
        for (const [key, name] of [
          ['statement', '요구사항'],
          ['expected', '완료 조건'],
        ]) {
          const label = el('label', name, fields)
          const input = el('input', '', label)
          input.value = item[key]
          input.maxLength = 500
          input.oninput = () => {
            item[key] = input.value
            edit()
          }
        }
      }
      refresh()
    }
    update()
    bind('applyGroups', async () => {
      const count = total.filter((i) => i.selected).length
      await render(
        await api('applyGroups', { key: n.proposal?.key || '', groups }),
      )
      status(
        '상세 조건 ' +
          count +
          '개를 반영하고 선택 기록을 남겼습니다. 검증은 별도로 실행하세요.',
      )
    })
  }
  bind('saveOrganize', async () => {
    if (dirty) await render(await api('save', { text: text.value }))
    $('intake').open = true
    $('intake').scrollIntoView({ block: 'start' })
  })
  bind('next', advance)
  bind('verifyPage', async () => {
    if (dirty) throw Error('먼저 저장하세요.')
    status('요구사항 검증 중…')
    await render(await api('verifyPage', { execute: true }))
    status(n.verification?.reason || '검증 결과를 확인하세요.')
  })
  const runtimeBar = $('cliRuntime')
  const stopButton = $('stopCli')
  const duration = (seconds) =>
    [Math.floor(seconds / 60), seconds % 60]
      .map((value) => String(value).padStart(2, '0'))
      .join(':')
  let activeKey,
    stopping,
    polling = false
  async function refreshRuntime() {
    if (polling) return
    polling = true
    try {
      const cli = await api('cliRuntime')
      const completed = activeKey && !cli
      runtimeBar.hidden = !cli
      activeKey = cli?.key
      if (!cli) {
        if (
          completed &&
          !busy &&
          !dirty &&
          !groupDirty &&
          !outlineDirty &&
          data?.flow.phase !== 'running'
        )
          await task(async () => render(await api('state')))
        return
      }
      $('cliName').textContent = cli.agent + ' · ' + cli.id
      $('cliClock').textContent =
        duration(cli.elapsed) + (cli.minutes ? ' / ' + cli.minutes + '분' : '')
      $('cliQuiet').textContent =
        cli.silent >= 60
          ? duration(cli.silent) + ' 동안 새 출력 없음 · 응답 대기 중'
          : '실행 중'
      stopButton.disabled = stopping === cli.key
      stopButton.textContent = stopButton.disabled ? '중단 중…' : '실행 중단'
    } catch {
      if (!runtimeBar.hidden) $('cliQuiet').textContent = '연결 확인 중'
    } finally {
      polling = false
    }
  }
  stopButton.onclick = async () => {
    if (!activeKey || stopping === activeKey) return
    stopping = activeKey
    stopButton.disabled = true
    try {
      await api('stopCli', { key: stopping })
      status('CLI 실행 중단을 요청했습니다.')
    } catch (e) {
      status(e.message, true)
    } finally {
      stopping = null
      await refreshRuntime()
    }
  }
  refreshRuntime()
  setInterval(refreshRuntime, 1000)
  setInterval(() => {
    if (!busy && data?.flow.phase === 'running')
      task(async () => {
        const fresh = await api('state')
        if (['qa', 'done'].includes(fresh.flow.phase)) {
          const page =
            fresh.nodes.find((p) => p.id === n.id && p.qa) ||
            fresh.nodes.find((p) => p.qa)
          $('brief').open = false
          $('qaTools').open = false
          await render(fresh, page?.id)
          $('work').scrollTop = 0
        } else if (JSON.stringify(fresh) !== JSON.stringify(data))
          await render(fresh)
      })
  }, 1300)
  function attachFiles(files) {
    return task(async () => {
      for (const file of files) {
        const kind = materialKind(file.name)
        if (file.size > 20 * 1024 * 1024 || !file.size)
          throw Error('파일당 1바이트~20MB까지 첨부할 수 있습니다.')
        const content = await new Promise((ok, fail) => {
          const reader = new FileReader()
          reader.onload = () => ok(reader.result.split(',')[1])
          reader.onerror = () => fail(reader.error)
          reader.readAsDataURL(file)
        })
        const { ref, line } = await api('attach', {
          kind,
          name: file.name,
          content,
        })
        const filePath =
          n.file.slice(0, n.file.lastIndexOf('/') + 1) + ref.slice(2)
        pending.set(filePath, { type: file.type, content })
        text.value = text.value.trimEnd() + '\n' + line + '\n'
        text.oninput()
        text.scrollTop = text.scrollHeight
      }
      status('파일을 복사했습니다. 저장하면 명세에 연결됩니다.')
    })
  }
  $('attachments').onchange = () => {
    const files = Array.from($('attachments').files)
    $('attachments').value = ''
    attachFiles(files)
  }
  receiveFiles(
    $('requestBox'),
    request,
    () => !$('editing').disabled && !busy,
    attachFiles,
  )
  bind('save', async () => {
    await render(await api('save', { text: text.value }))
    if (
      n.id === 'project' &&
      data.errors.every((e) => e.endsWith(' Missing requirements: required'))
    )
      status('저장 완료 · intent.md')
    else if (!data.errors.length)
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
  bind('changes', async () => alert(data.drift.join('\n')))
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
      await render(await api('create', { name }), 'routes/' + name)
    }
  })
  bind('setupCli', async () => {
    if (dirty) await render(await api('save', { text: text.value }))
    if (!discard()) return
    await render(await api('state'), 'project')
    $('brief').open = true
    if (advanced) {
      advanced = false
      controls()
    }
    $('projectOptions').open = true
    $('checkAgent').scrollIntoView({ block: 'center' })
    $('checkAgent').click()
  })
  bind('retryChecks', async () => {
    if (dirty) throw Error('먼저 작성한 내용을 저장하세요.')
    if (
      !confirm(
        warnRun() +
          ' 먼저 다시 검사하고, 명확히 실패한 항목만 자동 수정할까요?',
      )
    )
      return
    status('검증 기준을 확인하고 다시 검사하는 중…')
    const fresh = await api('retryChecks', { execute: true })
    await render(fresh)
    status(n.verification.reason || '검사 결과를 기록했습니다.')
  })
  bind('run', async () => {
    if (n.outlineDraft) {
      $('outline').open = true
      return $('outline').scrollIntoView({ block: 'start' })
    }
    if (!dirty && outlineDirty) return planRun()
    if (automatic()) return makePlan()
    if (dirty) await render(await api('save', { text: text.value }))
    const req = await api('run')
    if (req.issues.length) throw Error(req.issues.join(' · '))
    if (
      !confirm(
        req.agent +
          ' ' +
          req.args.join(' ') +
          '\n계획과 검수를 위해 명세, 첨부 자료, 소스와 화면 캡처를 제공자에 전송합니다. 독립 검토 및 최대 ' +
          n.settings.maxRepairAttempts +
          '회까지 반복 수정이 발생할 수 있습니다. 비용이 발생할 수 있습니다. 구현 후 로컬 앱을 실행하고 시안별로 자동 캡처할까요?',
      )
    )
      return
    status('에이전트 실행 중…')
    $('workProgress').hidden = false
    $('workProgress').replaceChildren()
    el('b', '구현 및 반복 검사 중', $('workProgress'))
    for (const item of n.verification.items)
      el('p', '○ ' + item.text, $('workProgress'))
    $('workProgress').scrollIntoView({ block: 'start' })
    let result
    try {
      result = await api('run', { execute: true })
    } finally {
      $('workProgress').hidden = true
    }
    await render(await api('state'))
    if (!$('qa').hidden && n.implemented) {
      $('brief').open = false
      $('work').scrollTop = 0
    }
    status(
      result.question || '구현 반영 · 변경 내용을 검토하세요.',
      !!result.question,
    )
  })
  bind('browserOpen', async () => {
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    try {
      status('브라우저에서 결과를 여는 중…')
      const { url } = await api('preview', { item: qaMode?.item })
      if (tab && !tab.closed) tab.location.replace(url)
      $('external').href = url
      $('external').hidden = !!tab
      status(
        tab
          ? '브라우저에서 결과를 열었습니다.'
          : '새 창이 차단됐습니다. 결과 링크를 눌러 주세요.',
      )
    } catch (error) {
      tab?.close()
      throw error
    }
  })
  function showCapture() {
    $('live').hidden = true
    $('frames').hidden = !$('qa').classList.contains('hasShot')
    $('frameStart').hidden = !$('frames').hidden
    $('tryApp').textContent = '직접 사용'
  }
  async function showLive() {
    if (qaMode?.verify) return
    try {
      const { url, ...entry } = await api('preview', { item: qaMode?.item })
      if ($('qa').hidden || $('qaTools').open) return
      if (qaMode) {
        qaMode.entry = entry
        entryHint()
      }
      $('live').sandbox.toggle('allow-forms', !!entry.forms)
      $('live').src = url
      $('live').hidden = false
      $('frameStart').hidden = $('frames').hidden = true
      $('tryApp').textContent = '캡처에서 위치 지정'
    } catch (e) {
      showCapture()
      status('실행 화면을 열 수 없습니다. ' + e.message, true)
    }
  }
  bind('tryApp', async () => {
    if ($('qa').hidden) {
      previewing = true
      $('qa').hidden = $('browserOpen').hidden = $('showHistory').hidden = false
      $('work').classList.add('hasApp')
      await showQA()
    }
    $('brief').open = false
    if (!$('live').hidden) {
      showCapture()
      if (!$('frameStart').hidden && n.settings.capture !== false) {
        $('qaTools').open = true
        await render(await snap($('design').value))
      }
    } else {
      $('qaTools').open = false
      await showLive()
    }
    planLabel()
    $('work').scrollTop = 0
  })
  $('qaTools').ontoggle = () => {
    if ($('qaTools').open) showCapture()
    else solo()
  }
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
    else if (n.variants.some((v) => v.capture))
      select.selectedIndex = n.variants.findIndex((v) => v.capture)
    const variant = select.value
    const q = n.variants[select.selectedIndex] || n.qa
    $('qa').classList.toggle('hasShot', !!q.capture)
    $('external').hidden = true
    $('frameStart').hidden = !!q.capture || !$('live').hidden
    $('frames').hidden = !q.capture || !$('live').hidden
    $('frameStart').onclick = () => $('capture').click()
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
    showRecording()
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
          '/' +
          n.settings.monkeyCount +
          ' ' +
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
    if (data.recordFeatures && life?.recordFeatures && !life.steps?.length)
      $('recordHint').textContent =
        '실행한 기능이 없습니다. 페이지에 scenario를 적거나 검사 설정에서 기획서 시나리오를 선택하세요.'
    await evidence(n, variant, q)
  }
  function showRecording() {
    $('recordFeatures').checked = data.recordFeatures
    $('recordHint').textContent = data.recordFeatures
      ? '모든 페이지에서 시나리오별 클릭 결과, 재진입 및 실패 화면을 기록합니다.'
      : '기능 검사는 계속합니다. 기본 화면과 디자인 비교는 저장됩니다.'
  }
  $('recordFeatures').onchange = () =>
    task(async () => {
      try {
        const result = await api('recordFeatures', {
          enabled: $('recordFeatures').checked,
        })
        data.recordFeatures = result.enabled
        status(
          '프로젝트 전체 · 다음 캡처부터 기능별 기록 ' +
            (result.enabled ? '켜짐' : '꺼짐'),
        )
      } finally {
        showRecording()
      }
    })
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
  bind('capture', async () => {
    if (dirty) throw Error('먼저 요구사항을 저장하세요.')
    const variant = $('design').value
    const policy = Object.fromEntries(
      ['pixels', 'monkey', 'plan'].map((k) => [k, $('test-' + k).checked]),
    )
    const repeat = policy.pixels && $('repeat').checked
    if (
      repeat &&
      !confirm(
        n.settings.agent +
          '에 명세, 문서 본문, 코드와 이미지(Codex·Claude Code)를 보내 최대 3회 수정합니다. 비용이 발생할 수 있습니다. 시작할까요?',
      )
    )
      return
    const button = $('capture')
    button.disabled = true
    try {
      status('화면을 캡처하고 기능을 검사하고 있습니다…')
      await render(await api('capture', { variant, policy }))
      $('brief').open = false
      if (policy.pixels && $('qaTools').open) compare(true)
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
  bind('captureAll', async () => {
    if (dirty) throw Error('먼저 요구사항을 저장하세요.')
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
    if (e.isComposing) return
    if (e.key === 'Escape' && editingItem) return $('cancelItem').click()
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key === 'Enter' &&
      [request, $('requestText')].includes(e.target)
    ) {
      e.preventDefault()
      if (editingItem) $('saveItem').click()
      else if (e.target === request && n.qa) $('run').click()
      else if (e.target === $('requestText')) $('fix').click()
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault()
      if (editingItem) $('saveItem').click()
      else if (outlineDirty) $('saveOutline').click()
      else if (groupDirty) $('applyGroups').click()
      else if (dirty) $('save').click()
    }
  })
  task(async () => {
    $('checksSlot').append($('requirementsProgress'))
    const initial = await api('state')
    await render(
      initial,
      initial.nodes.find((p) => p.qa && p.fields.path[0] === '/')?.id ??
        initial.nodes.find((p) => p.qa)?.id,
    )
  })
}
export function html(nonce, compose = false, root) {
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>IntentFrame Studio</title><style>${theme}${historyTheme}${studioTheme}${mapCSS}${goalStyle}${treeCSS}#goal[hidden]{display:none}#prototype{color:#82410e;background:#fff2da;padding:12px;border-radius:8px;line-height:1.6}</style><body>
<header><strong><span aria-hidden="true"><svg viewBox="0 0 40 32" width="32" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H3v24h6m22 0h6V4h-6"/><path d="M10 15l7 7 13-13"/></svg></span>IntentFrame Studio</strong><b id="project"></b><small id="framework"></small><span id="headline" role="status"></span><button id="modeToggle" hidden aria-pressed="false">검증 모드</button><button class="primary" id="next" hidden></button>
<section id="cliRuntime" hidden aria-label="현재 CLI 실행"><b id="cliName"></b><span id="cliClock" role="timer"></span><span id="cliQuiet" role="status"></span><button type="button" id="stopCli">실행 중단</button></section></header>
<main>
<button id="togglePages" aria-expanded="false" aria-controls="pageRail">페이지와 요구사항</button><nav id="pageRail"><div class="row"><b>페이지</b><button id="add" aria-label="페이지 추가">＋</button></div><div id="tree"></div><section id="reqRail" aria-label="페이지 요구사항" hidden></section>
<section id="reviewRail" hidden><h3 id="railCount"></h3><div id="proposalTree"></div><div id="reviewActions"></div></section>
<button class="primary" id="implementPending" hidden>구현하기</button>
<section id="stats"><b id="progressLabel"></b><div id="progressBar"></div><small id="reqTotal" style="display:block"></small><small id="total"></small></section></nav>
<div id="work"><div class="wrap">
<section id="proposalDetail" hidden><h2 id="draftTitle">구현할 항목을 선택하세요</h2><p id="draftHelp"></p><div id="draftFields" hidden><label>요구사항<input id="draftStatement" maxlength="500"></label><label>완료 조건<textarea id="draftExpected" maxlength="500"></textarea></label><button id="draftRemove">삭제</button></div><button id="closeDraft">요청으로 돌아가기</button></section>
<div class="row toolbar"><button id="reqBack" hidden>‹ 전체</button><h1 id="qaFile"></h1><small id="urlPath"></small><button id="editPage" hidden>요청 원본<small id="inputCount" hidden></small></button><button id="showChecks" aria-expanded="false" aria-controls="reviewPanel" hidden><span id="qaCount"></span></button><button id="showHistory" hidden>요청 기록</button><button id="tryApp" hidden>기본 화면 미리보기</button><button id="browserOpen" hidden>브라우저에서 열기 ↗</button><button id="deleteRequirement" hidden>삭제</button><a id="external" target="_blank" rel="noopener" hidden>결과 열기 ↗</a></div>
<section id="singleEdit" hidden aria-label="선택 항목 수정"><h2>요구사항 수정</h2><p id="itemTitle"></p>
<div class="row"><button data-field="statement">요구사항</button><button data-field="expected">완료 조건</button></div>
<div id="itemDock"><div class="composer" id="itemComposer"></div>
<p id="itemError" role="alert"></p>
<div class="row actions"><button id="cancelItem">취소</button><button id="saveItem">저장</button><button class="primary" id="rerunItem">이 항목만 다시 구현</button></div></div></section>
<p id="historyWarning" role="alert" hidden></p><button type="button" id="cliWarning" hidden></button><section id="workProgress" hidden></section>
<div class="nextCheck"><p id="summary" hidden></p><button id="setupCli" type="button" hidden>Codex 연결 설정</button><button id="retryChecks" type="button" hidden>미통과 항목 다시 검사·수정</button></div>
<p id="prototype" hidden></p>
<details id="brief"><summary id="file">요구사항</summary>
<fieldset id="editing"><section id="editor"><div class="row briefBar"><button id="advanced">고급 모드</button><button id="reverse" hidden>기존 코드에서 가져오기</button><button id="versions">저장 기록</button></div><div id="savedBriefs" hidden></div><div id="plain"><div class="row"><label id="requestLabel" for="request">어떤 기능이 필요한가요?</label><details id="versionTools"><summary>버전 지정</summary><div class="versionTools"><input id="version" aria-label="버전 이름" maxlength="48" placeholder="버전 이름 (예: 1.1)"><button id="extend">＋ 변경 요청 추가</button></div></details></div></div><div id="requestDock"><div class="composer" id="requestBox"><textarea id="request" rows="1" placeholder="요청·링크 입력 또는 이미지·파일 드래그"></textarea><div id="markdown" class="editor"><pre aria-hidden="true" id="lines"></pre><textarea wrap="off" placeholder="이 페이지에서 사용자가 할 수 있어야 하는 일을 적어 주세요." id="text" aria-label="Markdown" spellcheck="false"></textarea></div><div id="linked"></div>${picker('attachments', '파일당 최대 20MB')}</div><div class="row actions"><button id="saveOrganize">문장별 정리</button><button id="check">검증</button><button id="save">저장</button><button class="primary" id="run" title="구현하기 (Ctrl 또는 ⌘ + Enter)" hidden>이 페이지 구현·검증</button></div></div><details id="projectOptions"><summary>세부 설정</summary>${goalFields(root)}</details></section>
<aside id="inspector"><h2>적용 설정</h2><div id="form" class="inspector"></div><div id="limits"></div><h2>실행 기록</h2><div id="history"></div></aside>
<p id="planState" role="status" hidden></p></fieldset></details>
<details id="recordsPanel" hidden></details><details id="mcp" hidden><summary>MCP 연결 설정</summary><p>사용하는 AI 도구의 MCP 서버 설정에 아래 항목을 추가하세요. 연결한 도구는 이 프로젝트의 페이지, 요구사항, 검증 결과와 최근 변경 요청을 읽을 수 있습니다. 민감한 내용이 있는지 먼저 확인하세요.</p><textarea rows="9" style="width:100%" aria-label="MCP 서버 JSON" id="mcpText" readonly></textarea><button id="copyMcp">설정 복사</button></details>
<style>
${registerStyle}</style>
<div id="featureInfo"><section id="qaTarget" hidden></section><section id="qaDecision" hidden></section></div><section id="reqDetail" aria-label="선택한 요구사항" hidden></section><section id="qa" hidden>
<details id="qaTools"><summary id="qaTab">검수 도구</summary><div class="row viewTools"><button id="solo" class="active">결과</button><button id="side">나란히</button><button id="overlay">겹쳐 보기</button><button id="capture" class="primary">캡처</button></div><div class="row tools"><b>디자인</b><select id="design" aria-label="디자인"></select><button id="captureAll" hidden>전체 캡처</button><small id="designHint">디자인이 없으면 요구사항에 첨부하세요.</small><label id="opacity" hidden>실제 화면 비율 <input id="alpha" aria-label="투명도" type="range" value="50"><span id="value">50%</span></label></div>
<div class="recordBar"><label><input type="checkbox" role="switch" id="recordFeatures" aria-describedby="recordHint"> 기능별 캡처</label><small id="recordHint"></small></div>
<details id="final"><summary>검사 설정</summary><div class="row"><label><input id="test-pixels" type="checkbox"> 픽셀 차이 0개</label><label><input id="test-monkey" type="checkbox"> 몽키 테스트 <span id="monkeyCount">50</span>회</label><label><input id="test-plan" type="checkbox"> 기획서 시나리오 필수</label></div><small>선택한 검사는 이 시안의 완료 조건에 추가됩니다. 기획서(.md, .txt)에 ‘버튼 → 표시 문구’를 적어 주세요.</small><div class="row"><label><input id="repeat" type="checkbox" disabled> 픽셀 차이가 있으면 AI로 최대 3회 수정</label></div><small>위의 캡처 버튼으로 선택한 시안에 적용합니다. 다시 캡처하면 직접 확인한 조건은 초기화됩니다.</small></details><div class="row audit"><b id="renderState"></b><small id="visual"></small></div><details id="simulation" hidden><summary>로딩 화면 미리보기</summary><div class="row"><select id="loadingChoice" aria-label="로딩 화면"><option value="auto">자동</option><option value="skeleton">스켈레톤</option><option value="spinner">로딩 표시</option><option value="previous">이전 데이터 유지</option></select><button id="applyLoading">페이지에 적용</button></div><p id="loadingNote"></p><div id="loadingSample"></div></details><p id="finalResult" role="status"></p><div class="review"><div><h3>완료 조건</h3><div id="checks"></div></div><div><div class="row"><b>검사 통과율</b><b id="percent"></b></div><div id="bar"></div></div></div></details>
<button id="frameStart" hidden>현재 화면 불러오기</button>
<iframe hidden title="실행 중인 앱" id="live" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe><div id="frames" class="solo"><figure><figcaption>디자인</figcaption><div><img id="designImage" hidden alt="원본 디자인"><p>비교할 이미지를 선택하세요.</p></div></figure><figure><figcaption>기준 화면 <small id="size"></small></figcaption><div id="surface"><img id="actual" hidden alt="실제 앱 캡처"><p>캡처를 눌러 화면을 확인하세요.</p><i id="pin" hidden></i></div></figure></div>${panel}
</section>
<details id="outline" hidden><summary id="outlineTitle">페이지 구성</summary>
<p id="outlineHint"></p><div id="outlineEditor"></div>
<div class="row"><button id="dismissOutline">초안 닫기</button><button id="cancelOutline">편집 취소</button><button id="saveOutline">구성 저장</button><button class="primary" id="runOutline">저장 후 구현</button></div></details>
<details id="skillPanel" hidden></details><details id="breakdown" hidden><summary id="checklistTitle">상세 요구사항</summary><p>체크한 조건을 원본 요구사항에 추가합니다. 체크는 검증 통과를 뜻하지 않습니다.</p><div id="groupRows"></div><div class="row"><button id="cancelGroups">편집 취소</button><button id="applyGroups" class="primary">선택 저장</button></div></details><details id="intake" hidden><summary>요구사항 정리</summary><div id="drafts"></div></details><details id="requirementsProgress" hidden><summary>요구사항 검증</summary><div id="requirementsList"></div><button id="verifyPage">페이지 전체 검증만 실행</button></details>
<section id="reviewPanel" hidden><div class="row"><h2 class="phaseTitle">요구사항별 검증</h2><button id="closeChecks">접기</button></div>
<div id="atlas" aria-label="서비스 지도" hidden></div><section id="register" aria-label="프로젝트 요구사항"></section>
<div id="checksSlot"></div></section></div></div></main>
<dialog id="sourceDialog"><div class="row"><b id="sourceTitle"></b><a id="sourceDownload">원본 받기</a><button id="closeSource">닫기</button></div><div id="sourceBody"></div></dialog>
<footer id="footer"><span class="status"></span><span id="message" role="status">불러오는 중…</span><button id="changes" hidden></button><button id="accept" hidden>변경 승인</button></footer>
<script nonce="${nonce}">(${cliButtons.toString()})('${nonce}');(${client.toString()})('${nonce}',${!!compose},${evidenceUI.toString()},${indicator.toString()},${requestStatus.toString()},${registerUI.toString()},${mountMap.toString()},${zoomAt.toString()},${fit.toString()},${mapInput.toString()},${drawBranches.toString()},${moveBranch.toString()},${requirementTree.toString()},${mountTree.toString()},${drawVersionHistory.toString()},${diffVersions.toString()},${materialKind.toString()},${receiveFiles.toString()},${mountSkills.toString()},${reviewRail.toString()},${projectSection.toString()},${mountReview.toString()},${mountRecords.toString()},${filterTree.toString()})</script></body></html>`
}
