import { picker } from './material.mjs'
export const panel = `
<div class="feedback">
<div class="row"><h3><label for="requestText">다음 요구사항</label></h3><small id="basis"></small><button id="composeMore" aria-pressed="false">크게 쓰기</button></div>
<p id="originNote" hidden></p><div class="composer" id="changeBox"><textarea id="requestText" rows="1" maxlength="4000" aria-label="수정 요청" placeholder="수정할 내용을 적거나 파일을 드래그하세요."></textarea><div id="planQueue"></div>${picker('newPlan', '최대 5개 · 합계 20MB')}</div>
<div class="row feedbackActions"><div id="deferRequest"><button id="organize">요구사항에 추가</button><button id="note">기록만 남기기</button></div><button id="location" hidden title="선택한 위치 해제"></button><button class="primary" id="fix" title="요청하기 (Ctrl 또는 ⌘ + Enter)">요청하기</button><button id="clearDraft" title="작성 중인 초안 삭제" hidden>초안 지우기</button></div>
<small id="requestHelp"></small><p id="feedbackStatus" role="status"></p>
</div>
<div id="historyPanel"><details id="proof"><summary>요청 기록</summary><select id="historyFilter" aria-label="기록 필터"><option value="all">모든 기록</option><option value="changes">요청만 보기</option><option value="pending">보관 중인 요청</option></select><div id="events"></div></details></div>`

export function evidenceUI({
  receiveFiles,
  $,
  el,
  task,
  api,
  render,
  status,
  requestStatus,
  preview: showSource,
  getQa,
}) {
  function DB_NAME() {
    return 'intentframe-drafts'
  }
  function DB_VERSION() {
    return 1
  }
  function STORE_NAME() {
    return 'drafts'
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME(), DB_VERSION())
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME())) {
          db.createObjectStore(STORE_NAME(), { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }

  async function saveDraft(db, key, data) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME(), 'readwrite')
      tx.objectStore(STORE_NAME()).put({
        id: key,
        ...data,
        updatedAt: Date.now(),
      })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async function loadDraft(db, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME(), 'readonly')
      const req = tx.objectStore(STORE_NAME()).get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }

  async function deleteDraft(db, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME(), 'readwrite')
      tx.objectStore(STORE_NAME()).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  let page, variant, shot, point, scope
  const draft = new Map()
  const fileDrafts = new Map()
  const origins = new Map()
  let dbPromise = null
  let saving = 0,
    epoch = 0
  const keyForDraft = () =>
    JSON.stringify([page.projectKey, scope, page.qa.key])
  let saveFailed = false
  let beforeUnloadRegistered = false

  function ensureDB() {
    if (!dbPromise) dbPromise = openDB()
    return dbPromise
  }

  async function persistDraft({ skipFiles = false } = {}) {
    if (!scope || !page) return
    const key = keyForDraft()
    const files = fileDrafts.get(scope) || []
    const data = {
      message: $('requestText').value,
      point,
      record: shot?.record,
      files: skipFiles ? [] : files,
      origin: origins.get(scope)
        ? {
            key: origins.get(scope).key,
            baseVersion: origins.get(scope).baseVersion,
            revision: origins.get(scope).revision,
            capture: origins.get(scope).capture,
            point: origins.get(scope).point,
          }
        : null,
      qaKey: page.qa?.key,
    }
    try {
      saving++
      epoch++
      const db = await ensureDB()
      await saveDraft(db, key, data)
      saveFailed = false
    } catch (e) {
      saveFailed = true
      $('feedbackStatus').textContent =
        '브라우저에 초안을 저장할 수 없습니다. 창을 닫기 전에 내용을 복사하세요.'
    } finally {
      saving--
    }
  }

  async function restoreDraft() {
    if (!scope || !page) return
    const key = keyForDraft()
    try {
      const db = await ensureDB()
      const token = epoch
      const stored = await loadDraft(db, key)
      if (
        !stored ||
        key !== keyForDraft() ||
        epoch !== token ||
        draft.has(scope) ||
        fileDrafts.get(scope)?.length
      )
        return
      if (stored.qaKey && stored.qaKey !== page.qa?.key) {
        return
      }
      $('requestText').value = stored.message || ''
      draft.set(scope, stored.message || '')
      mark(
        shot?.record && shot.record === stored.record ? stored.point : null,
        false,
      )
      if (stored.origin) {
        origins.set(scope, stored.origin)
        showOrigin()
      }
      if (stored.files?.length) {
        filesInDraft(stored.files, { skipPersist: true })
      }
      updateClearDraftButton()
    } catch (e) {
      console.error('초안 복원 실패:', e)
    }
  }

  async function clearDraft() {
    if (!scope || !page) return
    const key = keyForDraft()
    try {
      const db = await ensureDB()
      await deleteDraft(db, key)
    } catch (e) {
      console.error('초안 삭제 실패:', e)
    }
  }

  function hasUnsavedDraft() {
    const msg = $('requestText').value?.trim()
    const files = fileDrafts.get(scope) || []
    const hasOrigin = origins.has(scope)
    const hasPoint = point !== null
    return msg || files.length > 0 || hasOrigin || hasPoint
  }

  function updateClearDraftButton() {
    const btn = $('clearDraft')
    if (hasUnsavedDraft()) {
      btn.hidden = false
    } else {
      btn.hidden = true
    }
  }

  $('clearDraft').onclick = async () => {
    if (
      !confirm(
        '작성 중인 초안(메시지, 첨부 파일, 위치 지정)을 모두 삭제할까요?',
      )
    )
      return
    $('requestText').value = ''
    draft.delete(scope)
    fileDrafts.delete(scope)
    origins.delete(scope)
    filesInDraft([], { skipPersist: true })
    mark(null, false)
    $('clearDraft').hidden = true
    $('feedbackStatus').textContent = '초안이 삭제되었습니다.'
    await clearDraft()
  }

  function expandRequest(active) {
    $('work').classList.toggle('composeMore', active)
    $('composeMore').setAttribute('aria-pressed', String(active))
    $('composeMore').textContent = active ? '결과 보기' : '크게 쓰기'
    $('work').scrollTop = 0
    if (active) $('requestText').focus()
  }
  $('composeMore').onclick = () =>
    expandRequest(!$('work').classList.contains('composeMore'))
  function filesInDraft(files, { skipPersist = false } = {}) {
    const dt = new DataTransfer()
    const box = $('planQueue')
    box.replaceChildren()
    files.forEach((file, i) => {
      dt.items.add(file)
      const row = el('div', '', box)
      el(
        'small',
        file.name +
          (/\.(md|markdown|txt|csv|json|png|jpe?g|webp)$/i.test(file.name)
            ? ''
            : ' · 원본 보관'),
        row,
      )
      const del = el('button', '빼기', row)
      del.setAttribute('aria-label', file.name + ' 빼기')
      del.onclick = () => {
        if (!$('newPlan').disabled) {
          const newFiles = files.filter((_, j) => j !== i)
          filesInDraft(newFiles)
        }
      }
    })
    $('newPlan').files = dt.files
    fileDrafts.set(scope, files)
    if (!skipPersist) {
      persistDraft()
      updateClearDraftButton()
    }
  }
  receiveFiles(
    $('changeBox'),
    $('requestText'),
    () => !$('newPlan').disabled,
    (files) => filesInDraft([...(fileDrafts.get(scope) || []), ...files]),
  )
  $('newPlan').onchange = () =>
    filesInDraft([...(fileDrafts.get(scope) || []), ...$('newPlan').files])
  function showOrigin() {
    const r = origins.get(scope)
    $('originNote').hidden = !r
    if (r)
      $('originNote').textContent =
        '이전 요청 ' +
        r.key.slice(-8) +
        ' · ' +
        (r.baseVersion || r.revision || '').slice(0, 8) +
        ' → 현재 버전 ' +
        page.qa.key.slice(0, 8) +
        (r.point && r.capture !== shot?.record
          ? ' · 화면이 바뀌어 위치는 다시 선택해 주세요.'
          : '')
  }
  const score = (s) =>
    !s
      ? '비교 시안 없음'
      : s.exact
        ? '픽셀 일치 · ' + s.total.toLocaleString() + '개 비교'
        : '차이 ' +
          s.changed.toLocaleString() +
          ' / ' +
          s.total.toLocaleString() +
          ' 픽셀'
  function mark(p, save = true) {
    point = p
    $('pin').hidden = !p
    $('location').hidden = !p
    $('location').textContent = p
      ? '위치 ' + p.x + ', ' + p.y + ' ×'
      : '화면을 눌러 위치 지정'
    if (p) {
      $('pin').style.left = ((p.x + 0.5) / shot.width) * 100 + '%'
      $('pin').style.top = ((p.y + 0.5) / shot.height) * 100 + '%'
    }
    if (save) persistDraft()
    updateClearDraftButton()
  }
  $('location').onclick = () => mark(null)
  $('actual').onclick = (e) => {
    if (!shot?.record) return
    const r = e.currentTarget.getBoundingClientRect()
    mark({
      x: Math.min(
        shot.width - 1,
        Math.floor(((e.clientX - r.left) / r.width) * shot.width),
      ),
      y: Math.min(
        shot.height - 1,
        Math.floor(((e.clientY - r.top) / r.height) * shot.height),
      ),
    })
    $('brief').open = false
    $('requestText').focus({ preventScroll: true })
  }
  $('requestText').oninput = () => {
    draft.set(scope, $('requestText').value)
    persistDraft()
    updateClearDraftButton()
  }
  async function submit(execute, intake = false) {
    const files = Array.from($('newPlan').files)
    if (files.length > 5) throw Error('자료는 최대 5개까지 첨부하세요.')
    if (files.reduce((s, f) => s + f.size, 0) > 20 * 1024 * 1024)
      throw Error('첨부 합계는 20MB까지입니다.')
    const additions = []
    for (const file of files) {
      const image = /\.(png|jpe?g|webp)$/i.test(file.name)
      if (image || !/[.](md|markdown|txt|csv|json)$/i.test(file.name)) {
        const content = await new Promise((ok, fail) => {
          const reader = new FileReader()
          reader.onload = () => ok(reader.result.split(',')[1])
          reader.onerror = () => fail(reader.error)
          reader.readAsDataURL(file)
        })
        additions.push({
          name: file.name.normalize('NFC'),
          image,
          attachment: !image,
          content,
        })
        continue
      }
      if (
        file.size > 256000 ||
        !/[.](md|markdown|txt|csv|json)$/i.test(file.name)
      )
        throw Error(
          '기획서는 64,000자 이하 MD, TXT, CSV, JSON 파일을 사용하세요.',
        )
      const text = await file.text()
      if (!text.trim() || text.length > 64000)
        throw Error('기획서는 1~64,000자로 작성하세요.')
      additions.push({ name: file.name.normalize('NFC'), text })
    }
    const message = $('requestText').value.trim()
      ? $('requestText').value
      : files.length
        ? (additions.some((f) => f.image || f.attachment)
            ? '첨부 자료 반영 · '
            : '추가 기획서 반영 · ') + additions.map((a) => a.name).join(', ')
        : ''
    if (!message) throw Error('글, 링크 또는 파일을 추가하세요.')
    const qa = getQa()
    const isVerify = qa?.verify === true
    const capture = isVerify ? false : page.settings.capture !== false
    let captureFailed = false
    if (
      execute &&
      !qa &&
      !confirm(
        page.settings.agent +
          '에 요청과 첨부 자료를 보내 구현할 항목을 정리할까요? 분석 비용이 발생할 수 있습니다.',
      )
    )
      return
    $('feedbackStatus').textContent = execute
      ? '요청을 정리하고 있습니다…'
      : '기록 중입니다…'
    $('requestText').readOnly = true
    $('newPlan').disabled = true
    $('fix').disabled = $('note').disabled = $('organize').disabled = true
    try {
      if (!shot?.record && capture) {
        try {
          const state = await api('capture', { variant })
          const current = state.nodes.find((n) => n.id === page.id)
          const selected = variant
            ? current.variants[current.designs.indexOf(variant)]
            : current.qa
          if (!selected.capture?.record)
            throw Error('기준 화면을 캡처하지 못했습니다.')
          shot = selected.capture
        } catch {
          execute = false
          captureFailed = true
        }
      }
      const currentScope = scope
      if (qa && captureFailed)
        throw Error('캡처에 실패했습니다. 작성 중인 내용을 보관합니다.')
      const result = await api('feedback', {
        captureFailed,
        qaItem: qa?.item,
        planning: isVerify && qa?.kind === '기획',
        version: page.qa.key,
        originRequest: origins.get(scope)?.key,
        arrange: execute,
        confirmTree: execute,
        kind: additions.some((f) => !f.image)
          ? 'plan'
          : /추가|신규|새로운|\badd\b/i.test(message)
            ? 'feature'
            : 'qa',
        message,
        additions,
        intake,
        updateBrief: execute || intake,
        point: isVerify ? null : point,
        variant,
        execute,
        record: isVerify ? undefined : shot?.record,
        detailMode: isVerify ? 'verify' : 'implement',
      })
      expandRequest(false)
      if (scope === currentScope && (!result.warning || result.qaAdded)) {
        draft.delete(scope)
        origins.delete(scope)
        $('requestText').value = ''
        filesInDraft([], { skipPersist: true })
        mark(null, false)
        await clearDraft()
      }
      if (execute && !result.warning && !captureFailed) {
        $('qaTools').open = false
        $('brief').open = false
      }
      await render(result.state)
      if (execute && !result.warning) $('work').scrollTop = 0
      if (result.intake) {
        $('intake').open = true
        $('intake').scrollIntoView({ block: 'start' })
      }
      if (result.qaAdded) {
        const messages = {
          rename: '이름을 변경했습니다.',
          detail: '왼쪽 트리에 추가했습니다.',
          update: '기능의 조건을 수정했습니다.',
          parent: '상위 요구사항을 추가했습니다.',
          test: '테스트를 저장했습니다. 테스트하기를 누르면 함께 실행합니다.',
        }
        $('feedbackStatus').textContent =
          result.warning || messages[result.detailKind]
      } else if (result.intake) {
        $('feedbackStatus').textContent = '원문을 등록했습니다.'
      } else if (result.proposal) {
        $('outline').open = true
        $('outline').scrollIntoView({ block: 'start' })
        $('feedbackStatus').textContent = '구현할 항목을 선택하세요.'
      } else if (result.duplicate) {
        $('feedbackStatus').textContent =
          '이미 정리한 요청입니다. 기존 항목을 선택해 다시 구현하세요.'
      } else {
        if (result.warning) {
          $('feedbackStatus').textContent = '요청 기록됨 · ' + result.warning
        } else {
          $('feedbackStatus').textContent = execute
            ? isVerify
              ? '테스트를 저장했습니다.'
              : capture
                ? '수정 후 캡처 완료 · 결과를 확인하세요.'
                : '수정 후 검수 기록을 확인하세요.'
            : captureFailed
              ? '기준 화면 캡처 실패 · 요청과 첨부만 보관했습니다. 기록에서 이어서 요청하세요.'
              : '수정 요청을 기록했습니다.'
        }
      }
      status($('feedbackStatus').textContent, !!result.warning || captureFailed)
      if (result.qaAdded) $('feedbackStatus').textContent = ''
    } catch (e) {
      $('feedbackStatus').textContent = e.message
      throw e
    } finally {
      $('requestText').readOnly = false
      $('newPlan').disabled = false
      $('fix').disabled = $('note').disabled = $('organize').disabled = false
    }
  }
  $('organize').onclick = () => task(() => submit(false, true))
  $('note').onclick = () => task(() => submit(false))
  $('fix').onclick = () => task(() => submit(true))
  const content = async (digest) => (await api('evidence', { digest })).content
  async function list() {
    const records = await api('history')
    const box = $('events')
    box.replaceChildren()
    const button = (parent, label, fn) => {
      const b = el('button', label, parent)
      b.onclick = () => task(fn)
      return b
    }
    function file(parent, name, digest) {
      button(parent, name, async () => {
        if (/\.(png|jpe?g|webp)$/i.test(name)) {
          const ext = name.split('.').pop().toLowerCase()
          return showSource(
            name,
            'image/' + (ext === 'jpg' ? 'jpeg' : ext),
            await content(digest),
          )
        }
        const link = document.createElement('a')
        link.download = name
        link.href =
          'data:application/octet-stream;base64,' + (await content(digest))
        link.click()
      })
    }
    function preview(parent, label, digest) {
      const b = button(parent, label, async () => {
        const img = parent.parentNode.querySelector('img')
        img.src = 'data:image/png;base64,' + (await content(digest))
        img.alt = label
        img.hidden = false
        for (const other of parent.querySelectorAll('[aria-pressed]'))
          other.setAttribute('aria-pressed', String(other === b))
      })
      b.setAttribute('aria-pressed', 'false')
    }
    const names = {
      'qa-request': '기능 요청',
      'detail-change': '요구사항 변경',
      'qa-case': '테스트 저장',
      'qa-result': 'QA 결과',
      'skill-run': '규칙 적용',
      'skill-approval': '규칙 승인',
      'outline-proposal': 'AI가 제안한 요구사항',
      'outline-saved': '페이지별 요구사항 저장',
      'outline-dismiss': '구성안 닫기',
      branch: '세부 요구사항 제안',
      transfer: '가져온 인계 기록',
      analysis: '검증 기준 저장',
      verification: '요구사항 검증',
      verificationCapture: '캡처 없이 검사',
      attest: '요구사항 직접 확인',
      requirements: '명세 변경',
      decision: '항목 검수',
      scope: '선택 작업',
      ignore: '기능 후보 제외',
      capture: '화면 캡처',
      feedback: '수정 요청',
      review: '완료 조건 확인',
      execution: 'AI 실행 결과',
      start: '구현 시작',
      failure: '수정 실패',
      captureFailure: '캡처 실패',
      result: '수정 반영',
    }
    const filter = $('historyFilter').value
    const entries = new Map()
    const hasFeedback = records.some((record) => record.type === 'feedback')
    if (!hasFeedback && filter === 'changes') {
      el(
        'p',
        '아직 추가 요청이 없습니다. 첫 요청과 자료는 요청 원본에서 확인하세요.',
        box,
      )
    }
    for (const r of records) {
      if (['saved', 'original'].includes(r.type)) continue
      if (
        r.request &&
        !(
          r.type === 'capture' &&
          records.some(
            (parent) =>
              parent.key === r.request && parent.variant !== r.variant,
          )
        )
      )
        continue
      const info = r.type === 'feedback' ? requestStatus(r, records) : null
      if (
        (filter === 'changes' && !info) ||
        (filter === 'pending' && !info?.pending)
      )
        continue
      const row = el('article', '', box)
      row.className = 'entry'
      row.dataset.kind = r.type
      if (info) entries.set(r.key, row)
      const children = records.filter((x) => x.request === r.key)
      const after = children.find(
        (x) => x.type === 'capture' && x.variant === r.variant,
      )
      const error = children.find(
        (x) => x.type === 'failure' || x.type === 'captureFailure',
      )
      const execution = children.find((x) => x.receipt)?.receipt || r.receipt
      el(
        'h3',
        info
          ? info.kind + ' · ' + info.label
          : r.type === 'qa-request' && r.detailMode !== 'implement'
            ? '테스트 요청'
            : names[r.type],
        row,
      )
      const versionDisplay = []
      if (info) {
        versionDisplay.push('요청 ' + r.key.slice(-8))
        if (r.originRequest)
          versionDisplay.push('이전 요청 ' + r.originRequest.slice(-8))
        if (!r.before)
          versionDisplay.push(r.captureFailed ? '기준 캡처 실패' : '캡처 없음')
      }
      if (r.type === 'feedback') {
        if (r.baseVersion || r.revision) {
          versionDisplay.push(
            '기준 버전 ' + (r.baseVersion || r.revision).slice(0, 8),
          )
        }
        const resultVersion =
          children.find((x) => x.type === 'result')?.version ??
          children.find((x) => x.type === 'result')?.revision
        if (resultVersion) {
          versionDisplay.push('→ 반영 버전 ' + resultVersion.slice(0, 8))
        }
      }
      el(
        'small',
        [
          new Date(r.at).toLocaleString(),
          ...versionDisplay,
          r.variant?.split('/').pop(),
          r.width && r.width + ' × ' + r.height,
          r.point && '위치 ' + r.point.x + ', ' + r.point.y,
        ]
          .filter(Boolean)
          .join(' · '),
        row,
      )
      if (r.type === 'requirements')
        for (const c of r.changes)
          el(
            'p',
            c.id +
              ' · ' +
              (c.removed ? '삭제' : 'v' + c.version) +
              ' · ' +
              (c.previous ? c.previous + ' → ' : '') +
              c.text,
            row,
          )
      if (r.type === 'decision')
        el(
          'p',
          r.item +
            ' · ' +
            {
              confirm: '직접 확인',
              approve: '승인',
              implementation: '구현 상태',
            }[r.kind] +
            ' · ' +
            (typeof r.value === 'boolean'
              ? r.value
                ? '완료'
                : '취소'
              : r.value) +
            ' ' +
            r.note,
          row,
        )
      if (r.type === 'scope') el('p', r.ids.join(', '), row)
      if (info) el('b', '요청 원문', row)
      if (r.message) el('p', r.message, row)
      const saved = children.find((c) => c.type === 'saved')
      const outline = children.find((c) => c.type === 'outline-saved')
      if (info && r.file) {
        const mode =
          !r.execute && !saved
            ? '기록만 보관'
            : children.some((c) => c.type === 'reuse')
              ? '기존 조건 재사용'
              : outline
                ? 'AI 구체화'
                : r.arrange
                  ? '구체화 미완료'
                  : '원문 그대로'
        el('small', mode + ' · ' + r.file, row)
        if (saved?.lines?.length) {
          el('b', '명세에 추가한 문장', row)
          for (const line of saved.lines) el('p', '• ' + line, row)
        }
      }
      function tree(parent, nodes) {
        const list = el('ul', '', parent)
        for (const i of nodes) {
          const entry = el('li', i.statement, list)
          el('small', '완료 조건 · ' + i.expected, entry)
          if (i.children?.length) tree(entry, i.children)
        }
      }
      if (outline?.addedItems?.length) {
        el('b', 'AI가 구체화한 세부 조건', row)
        tree(row, outline.addedItems)
      }
      for (const p of r.pages || []) {
        el('b', p.title + ' · ' + p.path, row)
        tree(row, p.items)
      }
      const life =
        after?.lifecycle ||
        children.find(
          (x) => x.type === 'verificationCapture' && x.variant === r.variant,
        )?.lifecycle ||
        error?.lifecycle ||
        r.lifecycle
      if (life) {
        const values = [
          life.pass ? '렌더링 통과' : '확인 필요 · ' + life.stage,
          '진입 DOM ' + (life.domMs ?? '—') + ' ms',
          '화면 준비 ' + (life.readyMs ?? '—') + ' ms',
          '이탈 ' + (life.left ? '확인' : '미확인'),
          '재진입 ' + (life.returnMs ?? '—') + ' ms',
        ]
        if (life.entry)
          values.push(
            '첫 콘텐츠 표시 ' + (life.entry.fcp ?? '—') + ' ms',
            '첫 Tab 포커스 ' + (life.focused || '—'),
            '가로 넘침 ' +
              life.entry.overflow +
              ' / ' +
              (life.returned?.overflow ?? '—') +
              ' px',
            '깨진 이미지 ' +
              life.entry.brokenImages +
              ' / ' +
              (life.returned?.brokenImages ?? '—'),
          )
        el(
          'p',
          values.join(' · ') +
            (life.errors.length ? '\n' + life.errors.join('\n') : ''),
          row,
        )
      }
      if (r.criterion)
        el('p', (r.pass ? '확인 · ' : '확인 해제 · ') + r.criterion, row)
      if (r.reason || error) el('p', r.reason || error.reason, row)
      if (execution)
        el(
          'p',
          [
            execution.agent,
            execution.model || execution.requestedModel,
            execution.applied
              ? '코드 반영'
              : execution.role === 'plan'
                ? '요구사항 분석'
                : execution.role === 'review'
                  ? '검수'
                  : '미반영',
            execution.tokens != null ? execution.tokens + ' 토큰' : '',
            execution.cost != null ? '$' + execution.cost : '',
          ]
            .filter(Boolean)
            .join(' · '),
          row,
        )
      if (r.score || after?.score)
        el(
          'p',
          (after ? '수정 후 · ' : '') + score(after?.score || r.score),
          row,
        )
      const tools = el('div', '', row)
      tools.className = 'recordTools'
      const files = el('div', '', row)
      files.className = 'recordFiles'
      files.setAttribute('role', 'group')
      files.setAttribute('aria-label', '관련 파일')
      if (info) {
        const jump = (key, label) =>
          button(tools, label, async () => {
            let target = entries.get(key)
            if (!target) {
              $('historyFilter').value = 'changes'
              const rows = await list()
              target = rows.get(key)
            }
            if (!target) throw Error('연결된 요청을 찾지 못했습니다.')
            target.tabIndex = -1
            target.focus({ preventScroll: true })
            target.scrollIntoView({ block: 'center' })
          })
        if (r.originRequest) jump(r.originRequest, '원본 요청 보기')
        for (const child of records.filter(
          (x) => x.originRequest === r.key && x.type === 'feedback',
        ))
          jump(
            child.key,
            (child.execute ? '실행 요청 ' : '후속 기록 ') + child.key.slice(-8),
          )
      }
      const img = el('img', '', row)
      img.hidden = true
      if (r.before) {
        preview(tools, '수정 전', r.before)
        const original = records.find((x) => x.key === r.capture)
        if (original?.pair) preview(tools, '수정 전 시안 비교', original.pair)
      }
      if (after) preview(tools, '수정 후', after.actual)
      const latest = children.find((c) => c.type === 'verification') || r
      if (latest.firstRecords) {
        const first = records.find(
          (c) =>
            latest.firstRecords.includes(c.key) &&
            c.variant === (r.variant || '') &&
            c.actual,
        )
        if (first) preview(tools, '1차 검사 화면', first.actual)
      }
      if (r.actual) preview(tools, '실제 화면', r.actual)
      const back = after?.returnImage || r.returnImage
      if (back) preview(tools, '재진입 화면', back)
      for (const test of life?.tests || []) {
        const label =
          (test.status === 'pass'
            ? '통과'
            : test.status === 'blocked'
              ? '환경 확인'
              : '실패') +
          ' · ' +
          test.title
        if (test.image) preview(tools, label, test.image)
        else el('p', label, tools)
      }
      if (life?.monkey) {
        const info = el('details', '', row)
        el(
          'summary',
          '몽키 테스트 ' +
            life.monkey.completed +
            '/' +
            (life.monkey.count ?? 50) +
            ' · ' +
            (life.monkey.pass ? '통과' : '미통과'),
          info,
        )
        el(
          'p',
          '시드 ' + life.monkey.seed + ' · ' + life.monkey.actions.join(' → '),
          info,
        )
        if (life.monkey.reason) el('p', life.monkey.reason, info)
      }
      if (life?.policy?.plan)
        el(
          'p',
          life.planPass
            ? '기획서 통과'
            : '기획서 미통과 ' + life.planIssues.join(' · '),
          row,
        )
      if (life?.steps) {
        if (life.recordFeatures === false) {
          el('small', '기능별 캡처 꺼짐 · 검사 결과만 기록', row)
        } else if (life.recordFeatures === true && life.steps.length === 0) {
          el('small', '실행된 기능 시나리오 없음', row)
        }
        for (const step of life.steps) {
          el(
            'p',
            [
              step.pass ? '통과' : '미통과',
              step.button,
              step.shows,
              step.onReturn,
              step.reason,
            ]
              .filter(Boolean)
              .join(' · '),
            row,
          )
          if (step.image) preview(tools, step.button + ' 클릭 후', step.image)
          if (step.returnedImage)
            preview(tools, step.button + ' 재진입 후', step.returnedImage)
          if (step.failureImage)
            preview(tools, step.button + ' 실패 화면', step.failureImage)
        }
      }
      if (r.type === 'transfer') {
        for (const change of r.changes) {
          el(
            'p',
            [change.kind, change.label, change.message, ...(change.files || [])]
              .filter(Boolean)
              .join(' · ') +
              ' · ' +
              change.from.slice(0, 8) +
              ' → ' +
              (change.to.slice(0, 8) || '반영 버전 없음'),
            row,
          )
          if (change.before) preview(tools, '인계 전 화면', change.before)
          if (change.after) preview(tools, '인계 후 화면', change.after)
        }
        for (const open of r.pending) el('p', '미해결 · ' + open, row)
      }
      for (const entry of [r, ...children]) {
        if (entry.contract) file(files, 'verification.json', entry.contract)
        if (entry.summary)
          el(
            'p',
            entry.summary.passed +
              '/' +
              entry.summary.total +
              ' · 수정 ' +
              entry.summary.attempts +
              '회 · ' +
              (entry.summary.rounds === 2
                ? '반복 검사 2회 · 불일치 ' +
                  entry.summary.unstable.length +
                  '건 · '
                : '') +
              entry.summary.reason,
            row,
          )
      }
      const pair = after?.pair || r.pair
      if (pair) {
        preview(tools, '시안과 결과', pair)
        file(files, 'comparison.png', pair)
      }
      if (r.message && info)
        button(tools, info.pending ? '이어서 요청' : '다시 작성', async () => {
          if (
            ($('requestText').value || $('newPlan').files.length || point) &&
            !confirm('작성 중인 내용과 첨부 파일을 이전 요청으로 교체할까요?')
          )
            return
          const files = new DataTransfer()
          for (const item of r.additions || []) {
            const bytes = Uint8Array.from(
              atob(await content(item.digest)),
              (ch) => ch.charCodeAt(0),
            )
            files.items.add(new File([bytes], item.name))
          }
          filesInDraft(Array.from(files.files))
          origins.set(scope, r)
          showOrigin()
          $('requestText').value = r.message
          $('requestText').dispatchEvent(new Event('input'))
          mark(
            r.point &&
              r.capture &&
              shot?.record === r.capture &&
              r.variant === variant
              ? r.point
              : null,
          )
          $('brief').open = false
          $('requestText').focus()
        })
      const updated = outline?.brief || saved?.brief
      if (updated) file(files, '반영한 명세.md', updated)
      if (r.brief) file(files, updated ? '요청 전 명세.md' : 'page.md', r.brief)
      if (r.project) file(files, 'intent.md', r.project)
      for (const plan of r.plans || []) {
        if (plan.digest) file(files, plan.name.split('/').pop(), plan.digest)
        else el('p', plan.url || plan.name + ' · 보관 크기 초과', row)
      }
      if (r.additions) {
        for (const { name, digest } of r.additions) {
          file(files, name, digest)
        }
      }
    }
    if (!box.children.length)
      el(
        'p',
        filter === 'pending'
          ? '보관 중인 요청이 없습니다.'
          : '아직 기록이 없습니다.',
        box,
      )
    return entries
  }
  $('historyFilter').onchange = () => task(list)
  $('proof').ontoggle = () => {
    if ($('proof').open) task(list)
  }
  return async (node, design, q) => {
    if (page && page.id !== node.id) expandRequest(false)
    page = node
    variant = design
    $('basis').textContent = '기준 버전 ' + node.qa.key.slice(0, 8)
    const qa = getQa()
    const isVerify = qa?.verify === true
    const next = JSON.stringify([
      node.id,
      design,
      qa?.item ?? null,
      ...(isVerify ? ['verify'] : []),
    ])
    $('fix').textContent = isVerify ? '테스트 추가' : '보내기'
    $('fix').title = $('fix').textContent + ' (Ctrl 또는 ⌘ + Enter)'
    $('requestText').placeholder = isVerify
      ? '어떤 동작을 했을 때 어떤 결과가 나와야 하나요?'
      : qa?.item
        ? '이 기능에서 수정하거나 추가할 내용을 적어 주세요.'
        : '요구사항을 적거나 이미지와 파일을 드래그하세요.'
    document.querySelector('label[for=requestText]').textContent = isVerify
      ? '테스트 추가'
      : qa
        ? '기능 변경'
        : '다음 요구사항'
    $('requestText').setAttribute(
      'aria-label',
      isVerify ? '테스트 추가' : qa ? '선택한 기능에 요청' : '수정 요청',
    )
    $('deferRequest').hidden = !!qa
    $('requestText').disabled = !!qa && !qa.item
    $('fix').disabled = !!qa && !qa.item
    const isRestoring = scope === next && shot?.record === q.capture?.record
    if (!isRestoring) {
      epoch++
      scope = next
      shot = q.capture
      mark(null, false)
      const prevFiles = fileDrafts.get(scope) || []
      filesInDraft(prevFiles, { skipPersist: true })
      $('requestText').value = draft.get(scope) || ''
      $('feedbackStatus').textContent = ''
      await restoreDraft()
      if (fileDrafts.get(scope)?.length) {
        persistDraft()
      }
    }
    shot = q.capture
    showOrigin()
    $('requestHelp').textContent = isVerify
      ? '기준과 테스트 코드를 저장합니다. 테스트하기로 이 기능의 테스트를 함께 실행합니다.'
      : (shot
          ? '현재 버전의 기본 캡처를 첨부합니다. '
          : page.settings.capture === false
            ? '캡처 없이 기록합니다. '
            : '요청 시 기본 화면을 자동 캡처합니다. ') +
        '원문과 검증 결과는 요청 기록에 남습니다.'
    $('visual').textContent = shot ? score(shot.score) : '캡처 대기'
    $('renderState').textContent = !shot?.lifecycle
      ? '렌더링 미확인'
      : shot.lifecycle.pass
        ? '진입 · 이탈 · 재진입 통과'
        : '렌더링 확인 필요'
    if ($('proof').open) await list()

    if (!beforeUnloadRegistered) {
      beforeUnloadRegistered = true
      window.addEventListener('beforeunload', (e) => {
        if ((saving || saveFailed) && hasUnsavedDraft()) {
          e.preventDefault()
          if (saveFailed) {
            e.returnValue =
              '초안 저장에 실패했습니다. 페이지를 떠나면 작성 중인 내용이 손실될 수 있습니다.'
          } else {
            e.returnValue =
              '작성 중인 초안이 있습니다. 페이지를 떠나면 내용이 손실됩니다.'
          }
        }
      })
    }
  }
}
