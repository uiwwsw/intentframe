import { requests, snapshot, applyRequest } from './session.mjs'
import { draftPage } from './reverse.mjs'
import { verdict } from './verdict.mjs'
const $ = (id) => document.getElementById(id)
let selected = 0,
  applied = [],
  view = 0
function validate() {
  const shown = snapshot(applied, view)
  const above =
    $('book').getBoundingClientRect().bottom <=
    $('date').getBoundingClientRect().top
  const visible = $('seats').getClientRects().length > 0
  const purple =
    getComputedStyle($('ticket')).backgroundColor === 'rgb(204, 186, 252)'
  const checks = [
    [
      'title',
      '공연명과 예매 버튼 표시',
      $('ticket').querySelector('h2').innerText === 'NIGHT SHIFT' &&
        $('book').getClientRects().length > 0,
    ],
    ['move', '예매 버튼이 날짜보다 위에 있음', above],
    [
      'seats',
      '잔여 42석 표시',
      visible && $('seats').innerText.trim() === '잔여 42석',
    ],
    ['color', '티켓 배경이 보라색임', purple],
  ].filter(([id]) => id === 'title' || applied.slice(0, view).includes(id))
  const result = verdict(
    checks.map(([id, , ok]) => ({ id, status: ok ? 'pass' : 'fail' })),
  )
  $('score').textContent =
    'v' +
    shown.version +
    ' 검증 ' +
    result.passed +
    '/' +
    result.total +
    ' · ' +
    result.percent +
    '%'
  $('results').replaceChildren(
    ...checks.map(([, label, ok]) => {
      const line = document.createElement('li')
      line.textContent = (ok ? '✓ 통과 · ' : '✗ 실패 · ') + label
      return line
    }),
  )
  $('brief').textContent =
    draftPage('routes/tickets', 'tickets/index.html', $('ticket').outerHTML) +
    (view
      ? '\n## 변경 요청\n' +
        applied
          .slice(0, view)
          .map(
            (id, i) =>
              '- v' + (i + 2) + ' · ' + requests.find((r) => r.id === id).label,
          )
          .join('\n')
      : '')
}
function row(tag, text, action) {
  const button = document.createElement('button')
  const label = document.createElement('small')
  label.textContent = tag
  button.append(label, text)
  button.onclick = action
  return button
}
const options = requests.map(({ kind: tag, label: text }, i) => {
  const button = row(tag, text, () => {
    selected = i
    draw(applied.length)
  })
  $('choices').append(button)
  return button
})
function draw(index) {
  view = index
  const state = snapshot(applied, index)
  $('ticket').classList.toggle('purple', state.purple)
  $('ticket').classList.toggle('moved', state.moved)
  $('ticket').append(state.moved ? $('date') : $('book'))
  $('seats').hidden = !state.seats
  $('compare').hidden = applied.length === 0
  $('compare').textContent = view === applied.length ? '이전 화면' : '최신 화면'
  $('booking').textContent = ''
  validate()
  $('current').textContent =
    'v' + (index + 1) + (index === applied.length ? ' · 최신' : ' · 이전')
  options.forEach((button, i) => {
    button.disabled = applied.includes(requests[i].id)
    button.setAttribute('aria-pressed', i === selected)
  })
  $('apply').disabled = selected < 0 || index !== applied.length
  $('apply').textContent =
    index !== applied.length
      ? '최신 버전에서 요청을 적용하세요'
      : selected < 0
        ? '완료 · 기록에서 화면을 비교해 보세요'
        : '요청 적용하기 →'
  $('history').replaceChildren()
  const entries = [
    '공연 예매 화면을 만들어 줘',
    ...applied.map((id) => requests.find((r) => r.id === id).label),
  ]
  entries.forEach((text, i) => {
    const button = row('v' + (i + 1), text, () => {
      draw(i)
      reveal(i)
    })
    button.className = 'version'
    button.setAttribute('aria-pressed', index === i)
    $('history').prepend(button)
  })
}
function reveal(i) {
  $('history')
    .querySelector('[aria-pressed=true]')
    .focus({ preventScroll: true })
  if (matchMedia('(max-width:820px)').matches)
    document.querySelector('.preview').scrollIntoView({ block: 'start' })
}
$('apply').onclick = () => {
  if (selected < 0) return
  applied = applyRequest(applied, requests[selected].id)
  selected = requests.findIndex((_, i) => !applied.includes(requests[i].id))
  draw(applied.length)
  reveal(applied.length)
}
$('compare').onclick = () =>
  draw(view === applied.length ? view - 1 : applied.length)
$('book').onclick = () => {
  $('booking').textContent = '예시 화면입니다. 실제 예매는 진행되지 않습니다.'
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('command').textContent)
    $('copy').textContent = '복사 완료'
  } catch {
    const range = document.createRange()
    range.selectNodeContents($('command'))
    const selection = getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    $('copy').textContent = '선택한 명령을 복사하세요'
  }
}
window.addEventListener('resize', validate)
$('reset').onclick = () => {
  applied.length = 0
  selected = 0
  draw(0)
  reveal(0)
}
draw(0)
