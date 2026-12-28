export const panel = `
<div class="feedback">
<div class="row"><h3>무엇을 바꿀까요?</h3><small id="basis"></small></div>
<textarea id="requestText" maxlength="4000" aria-label="수정 요청" placeholder="예: 로그인 버튼을 입력란 아래로 옮겨 주세요."></textarea>
<div class="row planRow"><label for="newPlan">기획서 추가</label><input id="newPlan" type="file" multiple accept=".md,.txt,.csv,.json"><small>글이나 기획서 중 하나만 있어도 됩니다. 최대 5개 · 파일당 64,000자</small></div>
<div class="row"><button id="location" title="선택한 위치 해제">화면을 눌러 위치 지정</button><button id="note">기록만 남기기</button><button class="primary" id="fix">수정 요청</button></div>
<p id="feedbackStatus" role="status"></p>
</div>
<div id="historyPanel"><details id="proof"><summary>버전별 요청과 검수 기록</summary><div id="events"></div></details></div>`

export function evidenceUI({ $, el, task, api, render, status }) {
  let page, variant, shot, point, scope
  const draft = new Map()
  const fileDrafts = new Map()
  $('newPlan').onchange = () =>
    fileDrafts.set(scope, Array.from($('newPlan').files))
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
  function mark(p) {
    point = p
    $('pin').hidden = !p
    $('location').disabled = !p
    $('location').textContent = p
      ? '위치 ' + p.x + ', ' + p.y + ' ×'
      : '화면을 눌러 위치 지정'
    if (p) {
      $('pin').style.left = ((p.x + 0.5) / shot.width) * 100 + '%'
      $('pin').style.top = ((p.y + 0.5) / shot.height) * 100 + '%'
    }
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
    $('requestText').focus({ preventScroll: true })
  }
  $('requestText').oninput = () => draft.set(scope, $('requestText').value)
  async function submit(execute) {
    const files = Array.from($('newPlan').files)
    if (files.length > 5) throw Error('기획서는 최대 5개까지 첨부하세요.')
    const additions = []
    for (const file of files) {
      if (file.size > 256000 || !/[.](md|txt|csv|json)$/i.test(file.name))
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
        ? '추가 기획서 반영 · ' + additions.map((a) => a.name).join(', ')
        : ''
    if (!message) throw Error('수정할 내용을 적거나 기획서를 첨부하세요.')
    if (!shot?.record) throw Error('먼저 화면을 캡처하세요.')
    if (
      execute &&
      !confirm(
        page.settings.agent +
          '에 요청, 명세, 기획서와 소스를 전송합니다. Codex에는 디자인과 화면 캡처도 전송합니다. 분석, 구현, 독립 검수와 최대 ' +
          (page.settings.autoRepair ? page.settings.maxRepairAttempts : 0) +
          '회 자동 수정에 비용이 발생할 수 있습니다. 계속할까요?',
      )
    )
      return
    $('feedbackStatus').textContent = execute
      ? '요청을 기록하고 수정 중입니다…'
      : '기록 중입니다…'
    $('requestText').readOnly = true
    $('newPlan').disabled = true
    $('fix').disabled = $('note').disabled = true
    try {
      const result = await api('feedback', {
        message,
        additions,
        updateBrief: execute,
        point,
        variant,
        execute,
        record: shot.record,
      })
      $('newPlan').value = ''
      draft.delete(scope)
      fileDrafts.delete(scope)
      $('requestText').value = ''
      mark(null)
      await render(result.state)
      const label = result.warning
        ? '요청 기록됨 · ' + result.warning
        : execute
          ? '수정 후 캡처 완료 · 결과를 확인하세요.'
          : '수정 요청을 기록했습니다.'
      $('feedbackStatus').textContent = label
      status(label, !!result.warning)
    } catch (e) {
      $('feedbackStatus').textContent = e.message
      throw e
    } finally {
      $('requestText').readOnly = false
      $('newPlan').disabled = !shot?.record
      $('fix').disabled = $('note').disabled = !shot?.record
    }
  }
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
    }
    function file(parent, name, digest) {
      button(parent, name, async () => {
        const link = document.createElement('a')
        link.download = name
        link.href =
          'data:application/octet-stream;base64,' + (await content(digest))
        link.click()
      })
    }
    function preview(parent, label, digest) {
      button(parent, label, async () => {
        const img = parent.parentNode.querySelector('img')
        img.src = 'data:image/png;base64,' + (await content(digest))
        img.alt = label
        img.hidden = false
      })
    }
    const names = {
      transfer: '가져온 인계 기록',
      analysis: '검증 기준 저장',
      verification: '요구사항 검증',
      verificationCapture: '캡처 없이 검사',
      attest: '요구사항 직접 확인',
      capture: '화면 캡처',
      feedback: '수정 요청',
      review: '완료 조건 확인',
      execution: 'AI 실행 결과',
      start: '구현 시작',
      failure: '수정 실패',
      captureFailure: '캡처 실패',
      result: '수정 반영',
    }
    if (!records.length) el('p', '아직 기록이 없습니다.', box)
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
      const row = el('article', '', box)
      row.className = 'entry'
      const children = records.filter((x) => x.request === r.key)
      const after = children.find(
        (x) => x.type === 'capture' && x.variant === r.variant,
      )
      const error = children.find(
        (x) => x.type === 'failure' || x.type === 'captureFailure',
      )
      const execution = children.find((x) => x.receipt)?.receipt || r.receipt
      const label =
        r.type === 'feedback'
          ? !r.execute
            ? '기록만 저장'
            : error
              ? '확인 필요'
              : after
                ? '수정 후 캡처 완료'
                : '결과 미확인'
          : ''
      el('h3', names[r.type] + (label ? ' · ' + label : ''), row)
      const versionDisplay = []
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
      if (r.message) el('p', r.message, row)
      const life = after?.lifecycle || error?.lifecycle || r.lifecycle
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
            execution.applied ? '반영' : '미반영',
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
      const img = el('img', '', row)
      img.hidden = true
      if (r.before) {
        preview(tools, '수정 전', r.before)
        const original = records.find((x) => x.key === r.capture)
        if (original?.pair) preview(tools, '수정 전 시안 비교', original.pair)
      }
      if (after) preview(tools, '수정 후', after.actual)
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
            change.message +
              ' · ' +
              change.from.slice(0, 8) +
              ' → ' +
              change.to.slice(0, 8),
            row,
          )
          if (change.before) preview(tools, '인계 전 화면', change.before)
          if (change.after) preview(tools, '인계 후 화면', change.after)
        }
        for (const open of r.pending) el('p', '미해결 · ' + open, row)
      }
      for (const entry of [r, ...children]) {
        if (entry.contract) file(tools, 'verification.json', entry.contract)
        if (entry.summary)
          el(
            'p',
            entry.summary.passed +
              '/' +
              entry.summary.total +
              ' · 수정 ' +
              entry.summary.attempts +
              '회 · ' +
              entry.summary.reason,
            row,
          )
      }
      const pair = after?.pair || r.pair
      if (pair) {
        preview(tools, '시안과 결과', pair)
        file(tools, 'comparison.png', pair)
      }
      if (r.message && r.variant === variant)
        button(tools, '다시 작성', async () => {
          if (
            $('requestText').value &&
            !confirm('작성 중인 문구를 교체할까요?')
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
          $('newPlan').files = files.files
          $('newPlan').onchange()
          $('requestText').value = r.message
          $('requestText').oninput()
          if (r.point && shot?.width === r.width && shot?.height === r.height)
            mark(r.point)
          $('requestText').focus()
        })
      if (r.brief) file(tools, 'page.md', r.brief)
      if (r.project) file(tools, 'intent.md', r.project)
      for (const plan of r.plans || []) {
        if (plan.digest) file(tools, plan.name.split('/').pop(), plan.digest)
        else el('p', plan.url || plan.name + ' · 보관 크기 초과', row)
      }
      if (r.additions) {
        for (const { name, digest } of r.additions) {
          file(tools, name, digest)
        }
      }
    }
  }
  $('proof').ontoggle = () => {
    if ($('proof').open) task(list)
  }
  return async (node, design, q) => {
    page = node
    variant = design
    $('basis').textContent = '기준 버전 ' + node.qa.key.slice(0, 8)
    const next = node.id + '|' + design + '|' + node.qa.key
    if (scope !== next) {
      const files = new DataTransfer()
      for (const file of fileDrafts.get(next) || []) files.items.add(file)
      $('newPlan').files = files.files
    }
    if (scope !== next || shot?.record !== q.capture?.record) {
      scope = next
      mark(null)
      $('requestText').value = draft.get(scope) || ''
      $('feedbackStatus').textContent = ''
    }
    shot = q.capture
    $('note').disabled = $('fix').disabled = !shot?.record
    $('requestText').disabled = $('newPlan').disabled = !shot?.record
    $('visual').textContent = shot ? score(shot.score) : '캡처 대기'
    $('renderState').textContent = !shot?.lifecycle
      ? '렌더링 미확인'
      : shot.lifecycle.pass
        ? '진입 · 이탈 · 재진입 통과'
        : '렌더링 확인 필요'
    if ($('proof').open) await list()
  }
}
