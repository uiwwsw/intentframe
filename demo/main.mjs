import { mountMap } from './map-ui.mjs'
import { zoomAt, fit } from './geometry.mjs'
import { mapInput } from './map-input.mjs'
import { suggest } from './refine.mjs'
import { requests, snapshot, applyRequest } from './session.mjs'
import { draftPage } from './reverse.mjs'
import { verdict } from './verdict.mjs'
const $ = (id) => document.getElementById(id)
const specs = [
  ['title', '공연명과 예매 버튼이 보인다'],
  ['move', '예매 버튼이 날짜 위에 있다'],
  ['seats', '잔여 좌석 42석을 표시한다'],
  ['color', '티켓 배경에 지정한 보라색을 쓴다'],
  ['book', '예매를 누르면 안내가 열린다'],
]
const labels = {
  pass: '통과',
  fail: '실패',
  unknown: '미검증',
  stale: '재검증 필요',
  missing: '미구현',
}
let applied = [],
  view = 0,
  selected = 1,
  versions = []
function button(box, text, fn) {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = fn
  $(box).append(b)
  return b
}
function measure(id) {
  const rect = (el) => el.getBoundingClientRect()
  if (id === 'title')
    return [
      $('ticket').querySelector('h2').innerText === 'NIGHT SHIFT' &&
        rect($('book')).width > 0,
      '공연명 NIGHT SHIFT · 예매 버튼 너비 ' +
        Math.round(rect($('book')).width) +
        'px',
    ]
  if (id === 'move') {
    const gap = rect($('date')).top - rect($('book')).bottom
    return [
      gap >= 0,
      gap >= 0
        ? '버튼 아래에서 날짜까지 ' + Math.round(gap) + 'px'
        : '예매 버튼이 날짜 아래에 있습니다.',
    ]
  }
  if (id === 'seats') {
    const value = rect($('seats')).width ? $('seats').innerText : ''
    return [value === '잔여 42석', value || '잔여 좌석이 보이지 않습니다.']
  }
  if (id === 'color') {
    const value = getComputedStyle($('ticket')).backgroundColor
    return [value === 'rgb(204, 186, 252)', '기대 #CCBAFC · 현재 ' + value]
  }
  $('booking').textContent = ''
  $('book').click()
  return [
    $('booking').innerText.includes('예시 화면'),
    $('booking').innerText || '안내가 표시되지 않았습니다.',
  ]
}
function inspect(index) {
  const [ok, why] = measure(specs[index][0])
  const version = versions[view]
  const result = { status: ok ? 'pass' : 'fail', why }
  version.results[index] = result
  version.log.push(
    'REQ-00' + (index + 1) + ' · ' + labels[result.status] + ' · ' + why,
  )
}
const atlas = mountMap($('atlas'), {
  fit,
  zoomAt,
  mapInput,
  act(action, page, v, item) {
    if (item) {
      selected = specs.findIndex((s) => s[0] === item.id)
      paint()
    }
    if (action === 'verify') $('verify').click()
    else if (action === 'fix') $('apply').click()
    else if (action === 'proof')
      $('results').scrollIntoView({ block: 'center' })
    else {
      if (page.id === 'notice') $('book').click()
      document.querySelector('.work').scrollIntoView({ block: 'start' })
    }
  },
})
function ticketMap(version, latest) {
  const moved = $('ticket').classList.contains('moved')
  const elements = [
    {
      key: 'title',
      tag: 'h1',
      label: 'NIGHT SHIFT',
      x: 0.06,
      y: 0.04,
      w: 0.88,
      h: 0.14,
    },
    {
      key: 'color',
      tag: 'img',
      label: '티켓 배경',
      x: 0.06,
      y: 0.22,
      w: 0.88,
      h: 0.32,
    },
    {
      key: 'date',
      tag: 'time',
      label: '03. 20　20:00',
      x: 0.06,
      y: moved ? 0.82 : 0.6,
      w: 0.54,
      h: 0.13,
    },
    {
      key: 'seats',
      tag: 'span',
      label: $('seats').hidden ? '좌석 미구현' : '잔여 42석',
      x: 0.63,
      y: moved ? 0.82 : 0.6,
      w: 0.31,
      h: 0.13,
    },
    {
      key: 'book',
      tag: 'button',
      label: '예매하기',
      path: '#booking',
      x: 0.06,
      y: moved ? 0.59 : 0.78,
      w: 0.88,
      h: 0.17,
    },
  ]
  const items = specs.map(([id, text], i) => ({
    id,
    text,
    element: id === 'move' ? 'book' : id,
    ...version.results[i],
    reason: version.results[i].why,
    fixable:
      latest && requests.some((r) => r.id === id) && !applied.includes(id),
  }))
  const sample = {
    sample: true,
    measured: true,
    variant: '',
    width: 310,
    height: 232,
  }
  atlas.update(
    {
      name: '공연 예매 예시',
      policies: ['예매 전에 공연 일시와 남은 좌석을 확인할 수 있어야 합니다.'],
      pages: [
        {
          id: 'ticket',
          title: '공연 예매 · v' + (view + 1),
          path: '/tickets',
          ready: latest,
          views: [{ ...sample, elements, items }],
        },
        {
          id: 'notice',
          title: '예매 후 안내',
          path: '#booking',
          ready: latest,
          views: [
            {
              ...sample,
              items: [{ ...items[4], element: 'message' }],
              elements: [
                {
                  key: 'message',
                  tag: 'h2',
                  label: '실제 예매는 진행되지 않습니다',
                  x: 0.04,
                  y: 0.32,
                  w: 0.92,
                  h: 0.36,
                },
              ],
            },
          ],
        },
      ],
    },
    'ticket',
    items[selected].element,
  )
}
function paint() {
  const version = versions[view]
  const latest = view === applied.length
  ticketMap(version, latest)
  const result = verdict(version.results)
  const count = version.results.filter((r) => r.approved).length
  $('score').textContent =
    'v' +
    (view + 1) +
    ' 검증 ' +
    result.passed +
    '/' +
    result.total +
    ' · ' +
    result.percent +
    '%'
  $('counts').textContent =
    '자동 통과 ' +
    result.passed +
    ' / ' +
    result.total +
    '　실패 ' +
    result.failed.length +
    '　승인 ' +
    count
  $('choices').replaceChildren()
  specs.forEach(([, text], i) => {
    const r = version.results[i]
    const row = button('choices', text, () => {
      selected = i
      paint()
    })
    row.setAttribute('aria-pressed', selected === i)
    const code = document.createElement('small')
    code.textContent = '0' + (i + 1)
    const badge = document.createElement('span')
    badge.className = r.status
    badge.textContent = r.approved ? '승인됨' : labels[r.status]
    row.prepend(code)
    row.append(badge)
  })
  const current = version.results[selected]
  $('reason').textContent =
    'REQ-00' +
    (selected + 1) +
    ' · ' +
    (current.why || '브라우저에서 이 조건을 검증해 보세요.')
  $('verify').disabled = !latest
  $('approve').disabled = !latest || current.status !== 'pass'
  $('approve').textContent = current.approved ? '승인 취소' : '승인'
  $('apply').hidden =
    !latest ||
    !requests.some((r) => r.id === specs[selected][0]) ||
    applied.includes(specs[selected][0])
  $('apply').textContent = selected === 2 ? '구현 후 검증' : '수정 후 검증'
  $('history').replaceChildren()
  versions.forEach((v, i) => {
    const b = button('history', 'v' + (i + 1) + '　' + v.title, () => draw(i))
    b.className = 'version'
    b.setAttribute('aria-pressed', view === i)
  })
  $('results').replaceChildren(
    ...version.log
      .slice()
      .reverse()
      .map((text) => {
        const li = document.createElement('li')
        li.textContent = text
        return li
      }),
  )
  $('brief').textContent =
    draftPage('routes/tickets', 'tickets/index.html', $('ticket').outerHTML) +
    '\n## 요구사항\n' +
    specs
      .map(
        ([, text], i) =>
          '- REQ-00' +
          (i + 1) +
          ' · ' +
          text +
          ' [' +
          labels[version.results[i].status] +
          (version.results[i].approved ? ' · 승인' : '') +
          ']',
      )
      .join('\n') +
    '\n\n## 변경 및 검증 기록\n' +
    versions
      .slice(0, view + 1)
      .map(
        (v, i) =>
          '### v' +
          (i + 1) +
          ' ' +
          v.title +
          '\n' +
          v.log.map((s) => '- ' + s).join('\n'),
      )
      .join('\n')
}
function draw(index) {
  view = index
  const state = snapshot(applied, index)
  $('ticket').classList.toggle('purple', state.purple)
  $('ticket').classList.toggle('moved', state.moved)
  $('ticket').append(state.moved ? $('date') : $('book'))
  $('seats').hidden = !state.seats
  $('compare').hidden = !applied.length
  $('compare').textContent = view === applied.length ? '이전 화면' : '최신 화면'
  $('booking').textContent = ''
  $('current').textContent =
    'v' + (view + 1) + (view === applied.length ? ' · 최신' : ' · 이전')
  paint()
}
$('apply').onclick = () => {
  const id = specs[selected][0]
  const title = requests.find((r) => r.id === id).label
  const results = versions[view].results.map((r) =>
    ['unknown', 'missing'].includes(r.status)
      ? { ...r }
      : { status: 'stale', why: '화면이 바뀌었습니다. 다시 검증하세요.' },
  )
  applied = applyRequest(applied, id)
  versions.push({
    title,
    results,
    log: ['v' + (view + 1) + '에서 요청 · ' + title],
  })
  draw(applied.length)
  inspect(selected)
  paint()
  if (matchMedia('(max-width:820px)').matches)
    document.querySelector('.preview').scrollIntoView()
}
$('verify').onclick = () => {
  inspect(selected)
  paint()
}
$('approve').onclick = () => {
  const r = versions[view].results[selected]
  r.approved = !r.approved
  versions[view].log.push(
    'REQ-00' + (selected + 1) + (r.approved ? ' 직접 승인' : ' 승인 취소'),
  )
  paint()
}
$('compare').onclick = () =>
  draw(view === applied.length ? view - 1 : applied.length)
$('book').onclick = () => {
  $('booking').textContent = '예시 화면입니다. 실제 예매는 진행되지 않습니다.'
}
function reset() {
  applied = []
  selected = 1
  versions = [
    {
      title: '공연 예매 페이지 초안',
      results: specs.map((_, i) =>
        i === 2
          ? { status: 'missing', why: '화면에 좌석 수가 없습니다.' }
          : { status: 'unknown' },
      ),
      log: [],
    },
  ]
  draw(0)
  inspect(0)
  inspect(1)
  paint()
}
$('reset').onclick = reset
reset()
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

function drafts() {
  $('specDoc').hidden = true
  $('draftRows').replaceChildren()
  const entries = []
  for (const line of $('rawText').value.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const raw = line.trim().replace(/^[-*+]\s+/, '')
    const draft = suggest(raw)
    const row = document.createElement('article')
    const label = document.createElement('label')
    const kind = {
      observation: '상태 설명',
      ambiguous: '확인 필요',
      change: '변경 요청',
      requirement: '요구사항',
      scenario: '시나리오',
    }[draft.kind]
    label.textContent = kind + ' · ' + raw
    const statement = document.createElement('input')
    statement.value = draft.statement
    statement.setAttribute('aria-label', '정리본')
    label.append(statement)
    const expected = document.createElement('input')
    expected.placeholder = '완료 조건을 입력하세요'
    expected.setAttribute('aria-label', '완료 조건')
    const use = document.createElement('select')
    use.setAttribute('aria-label', '사용 방식')
    for (const name of ['정리본 채택', '참고로 보관', '확인 대기'])
      use.add(new Option(name, name))
    if (draft.question) use.value = '확인 대기'
    const question = document.createElement('p')
    question.textContent = draft.question
    row.append(label, expected, use, question)
    $('draftRows').append(row)
    entries.push({ raw, statement, expected, use, question })
  }
  $('specPreview').disabled = !entries.length
  $('specPreview').onclick = () => {
    $('specDoc').textContent = [
      '# 요구사항 검토 초안',
      ...entries.map(({ raw, statement, expected, use, question }, i) =>
        [
          '',
          '## ' + (i + 1) + ' · ' + use.value,
          '- 원문 · ' + raw,
          '- 정리본 · ' + statement.value,
          '- 완료 조건 · ' + (expected.value || '미정'),
          use.value === '확인 대기'
            ? '- 질문 · ' +
              (question.textContent || '대상과 결과를 확인하세요.')
            : '',
        ].join('\n'),
      ),
    ].join('\n')
    $('specDoc').hidden = false
  }
}
$('rawText').oninput = drafts
$('draftRows').oninput = () => {
  $('specDoc').hidden = true
}
drafts()
