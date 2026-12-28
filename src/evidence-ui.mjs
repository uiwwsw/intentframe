export const panel = `
<div class="feedback">
<h3>이 화면에서 수정할 내용</h3>
<textarea id="requestText" maxlength="4000" aria-label="수정 요청" placeholder="예: 로그인 버튼을 입력란 아래로 옮겨 주세요."></textarea>
<div class="row"><button id="location" title="선택한 위치 해제">화면을 눌러 위치 지정</button><button id="note">기록만 남기기</button><button class="primary" id="fix">수정 요청</button></div>
<p id="feedbackStatus" role="status"></p>
</div>
<div id="historyPanel"><details id="proof"><summary>검수 근거와 기록 보기</summary><div id="events"></div></details></div>`

export function evidenceUI({ $, el, task, api, render, status }) {
  let page, variant, shot, point, scope
  const draft = new Map()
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
    const message = $('requestText').value
    if (!message.trim()) throw Error('수정할 내용을 적어 주세요.')
    if (!shot?.record) throw Error('먼저 화면을 캡처하세요.')
    if (
      execute &&
      !confirm(
        page.settings.agent +
          '에 수정 요청, 명세, 연결된 텍스트와 소스를 전송합니다. Codex에는 시안과 현재 화면도 전송합니다. 비용이 발생할 수 있습니다. 수정 후 앱을 실행해 다시 캡처할까요?',
      )
    )
      return
    $('feedbackStatus').textContent = execute
      ? '요청을 기록하고 수정 중입니다…'
      : '기록 중입니다…'
    $('requestText').readOnly = true
    $('fix').disabled = $('note').disabled = true
    try {
      const result = await api('feedback', {
        message,
        point,
        variant,
        execute,
        record: shot.record,
      })
      draft.delete(scope)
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
      el(
        'small',
        [
          new Date(r.at).toLocaleString(),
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
      if (life?.monkey) {
        const info = el('details', '', row)
        el(
          'summary',
          '몽키 테스트 ' +
            life.monkey.completed +
            '/50 · ' +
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
      for (const step of life?.steps || []) {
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
      }
      const pair = after?.pair || r.pair
      if (pair) {
        preview(tools, '시안과 결과', pair)
        file(tools, 'comparison.png', pair)
      }
      if (r.message && r.variant === variant)
        button(tools, '다시 작성', () => {
          if (
            $('requestText').value &&
            !confirm('작성 중인 문구를 교체할까요?')
          )
            return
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
    }
  }
  $('proof').ontoggle = () => {
    if ($('proof').open) task(list)
  }
  return async (node, design, q) => {
    page = node
    variant = design
    const next = node.id + '|' + design
    if (scope !== next || shot?.record !== q.capture?.record) {
      scope = next
      mark(null)
      $('requestText').value = draft.get(scope) || ''
      $('feedbackStatus').textContent = ''
    }
    shot = q.capture
    $('note').disabled = $('fix').disabled = !shot?.record
    $('requestText').disabled = !shot?.record
    $('visual').textContent = shot ? score(shot.score) : '캡처 대기'
    $('renderState').textContent = !shot?.lifecycle
      ? '렌더링 미확인'
      : shot.lifecycle.pass
        ? '진입 · 이탈 · 재진입 통과'
        : '렌더링 확인 필요'
    if ($('proof').open) await list()
  }
}
