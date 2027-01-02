import { revision } from './session.mjs'
import { briefs } from './briefs.mjs'
import { inspect, shop, inspectBoundary } from './shop.mjs'
import { verdict } from './verdict.mjs'
import { requirementTree } from './tree-model.mjs'
import { drawVersionHistory } from './version-view.mjs'
import { diffVersions } from './version-diff.mjs'

const $ = (selector) => document.querySelector(selector)
const panel = $('#panel')
const next = $('#next')
function el(tag, text, parent, cls = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = cls
  parent.append(node)
  return node
}
function show(title, body) {
  $('#dialogTitle').textContent = title
  $('dialog p').textContent = body
  $('dialog').showModal()
}
$('dialog button').onclick = () => $('dialog').close()
$('#store').onclick = () =>
  show(
    'PICO PIZZA',
    '포장 전용 매장 예시입니다. 피자를 담고 수량을 바꿔 보세요. 이 화면에서는 실제 주문이 접수되지 않습니다.',
  )
$('#copy').onclick = async (e) => {
  const button = e.currentTarget
  try {
    await navigator.clipboard.writeText($('code').textContent)
    button.textContent = '복사 완료'
    setTimeout(() => (button.textContent = '복사'), 1800)
  } catch {
    show('명령어를 직접 복사하세요', $('code').textContent)
  }
}

let versions, active, build, readCart, selected, collapsed, verifying, extra
const boundary =
  '10판에서 담기를 눌러도 10판이고, 한 판 빼면 다시 담을 수 있어야 해.'
function addVersion(number) {
  active = {
    ...revision(number),
    ...briefs[number - 1],
    at: new Date().toISOString(),
    title: '피자 주문',
    runs: [],
    files: [],
    attachments: [],
  }
  versions.push(active)
}
function flatten(items) {
  return items.flatMap((i) => [i, ...flatten(i.children)])
}
function check(id) {
  const items = flatten(active.items)
    .filter((i) => !id || i.id === id)
    .map(({ id, text, expected }) => {
      let [passed, reason] = inspect(id, build)
      const baseResult = { status: passed ? 'pass' : 'fail', reason }
      let boundaryResult
      if (id === 'limit' && extra) {
        const [ok, detail] = inspectBoundary(build)
        boundaryResult = { status: ok ? 'pass' : 'fail', reason: detail }
        if (!ok) {
          passed = false
          reason = detail
        }
      }
      return {
        id,
        text,
        expected,
        baseResult,
        boundaryResult,
        reason,
        status: passed ? 'pass' : 'fail',
        source: 'page.md#' + id,
      }
    })
  active.runs.unshift({
    items,
    version: '구현 v' + build,
    at: new Date().toISOString(),
  })
  active.implemented = active.number === build
  active.verification = score()
}
function results() {
  const byId = new Map()
  for (const run of active.runs)
    for (const item of run.items)
      if (!byId.has(item.id)) byId.set(item.id, item)
  return flatten(active.items).map(
    (item) =>
      byId.get(item.id) || {
        ...item,
        source: 'page.md#' + item.id,
        status: 'unknown',
      },
  )
}
function score() {
  const { passed, total } = verdict(results())
  return '검증 통과 ' + passed + '/' + total
}
function tree() {
  const summary = el('div', score(), panel, 'score')
  const bar = el('progress', '', summary)
  bar.max = 100
  bar.value = verdict(results()).percent
  bar.setAttribute('aria-label', '검증 통과율')
  const outline = (items) =>
    items.map((i) => ({ key: i.id, children: outline(i.children) }))
  const branches = requirementTree({
    file: 'page.md',
    outline: { items: outline(active.items) },
    verification: { items: results() },
  })
  function render(nodes, parent) {
    const list = el('ul', '', parent)
    for (const { item, children, passed, total, state } of nodes) {
      const li = el('li', '', list)
      const row = el('div', '', li, 'node')
      if (children.length) {
        const toggle = el('button', '', row, 'toggle')
        toggle.append($('#chevronIcon').content.cloneNode(true))
        toggle.setAttribute('aria-expanded', String(!collapsed))
        toggle.setAttribute(
          'aria-label',
          '하위 요구사항 ' + (collapsed ? '펼치기' : '접기'),
        )
        toggle.onclick = () => {
          collapsed = !collapsed
          if (collapsed && children.some((child) => child.item.id === selected))
            selected = item.id
          view('tree')
          $('.toggle').focus()
        }
      }
      const button = el('button', '', row, 'item ' + state)
      button.setAttribute('aria-pressed', String(item.id === selected))
      button.dataset.id = item.id
      const mark = el('span', '', button, 'mark')
      if (state === 'pass') {
        mark.append($('#passIcon').content.cloneNode(true))
      } else {
        mark.textContent = state === 'fail' ? '!' : '·'
      }
      mark.setAttribute('aria-hidden', 'true')
      const label = el('span', item.text, button)

      if (children.length) el('small', passed + '/' + total, button)
      button.setAttribute(
        'aria-label',
        item.text +
          ' · ' +
          (state === 'pass' ? '통과' : state === 'fail' ? '실패' : '대기') +
          ' ' +
          passed +
          '/' +
          total,
      )
      button.onclick = () => {
        selected = item.id
        view('tree')
        $('.item[aria-pressed=true]').focus()
      }
      if (children.length && !collapsed) render(children, li)
    }
  }
  render(branches, panel)
  const current = results().find((i) => i.id === selected)
  const details = el('div', '', panel, 'proof')
  el('div', '기대 결과', details)
  el('p', current.expected, details)
  if (current.reason) el('small', current.reason, details, current.status)
  if (verifying) tests(current)
}
function tests(item) {
  const host = $('#testPanel')
  host.replaceChildren()
  el('small', '검증 모드 · 요구사항 v' + active.number, host)
  el('h2', item.text, host)
  const row = (label, status, reason) => {
    const box = el('div', '', host, 'case')
    el(
      'b',
      status === 'pass' ? '통과' : status === 'fail' ? '실패' : '대기',
      box,
      status,
    )
    el('span', label, box)
    if (reason) el('small', reason, box)
  }
  row(
    item.expected,
    item.baseResult?.status || item.status,
    item.baseResult?.reason,
  )
  if (item.id === 'limit' && extra) {
    row(
      boundary,
      item.boundaryResult?.status || 'unknown',
      item.boundaryResult?.reason,
    )
    const code = el('details', '', host)
    el('summary', '저장된 테스트 코드', code)
    el('pre', inspectBoundary.toString(), code)
  }
  const count = active.runs.filter((r) =>
    r.items.some((i) => i.id === item.id),
  ).length
  el(
    'p',
    '실행 기록 ' +
      count +
      '회 · 이 데모는 준비된 테스트를 브라우저에서 실행합니다.',
    host,
  )
  if (item.id !== 'limit') {
    const run = el('button', '테스트하기', host)
    run.onclick = () => {
      check(item.id)
      view('tree')
    }
  }
}
function view(name) {
  for (const button of document.querySelectorAll('[data-view]'))
    button.setAttribute('aria-pressed', String(button.dataset.view === name))
  panel.replaceChildren()
  panel.className = name
  panel.scrollTop = 0
  if (name === 'history')
    drawVersionHistory({ body: panel, versions, el, diffVersions })
  if (name === 'original') {
    for (const v of versions) {
      el('b', 'v' + v.number + ' 요청', panel)
      el('p', v.request, panel)
    }
    const md = el('details', '', panel)
    el('summary', '현재 page.md 보기', md)
    el('pre', active.markdown, md)
  }
  if (name === 'tree') tree()
}
for (const b of document.querySelectorAll('[data-view]'))
  b.onclick = () => view(b.dataset.view)

function render() {
  $('#version').textContent = '요구사항 v' + active.number
  $('#build').textContent = '구현 v' + build
  $('#toggle').textContent = verifying ? '구현 모드' : '검증 모드'
  $('.shop').hidden = verifying
  $('#testPanel').hidden = !verifying
  if (!verifying) $('#testPanel').replaceChildren()
  const request = $('#request')
  const hint = $('.action small')
  request.replaceChildren()
  function action(step, title, text, label, help, failed = false) {
    updateJourney(step, failed)
    el('b', step + '/5　' + title, request)
    el('span', text, request)
    next.textContent = label
    hint.textContent = help
  }
  const result = results().find((i) => i.id === 'limit')
  if (active.number === 2) {
    action(
      1,
      '기능 추가',
      revision(3).request,
      '요구사항에 추가',
      '예시 요청을 트리에 저장하면 요구사항이 v2에서 v3으로 바뀝니다. 데모에서는 AI를 호출하지 않습니다.',
    )
  } else if (build === 3) {
    action(
      5,
      '검증 통과',
      result.reason,
      '변경 이력 보기',
      '변경 이력에서 요구사항 v3에 저장된 수정 전후의 검사 결과를 비교하세요.',
    )
  } else if (!verifying) {
    action(
      2,
      '구현 확인',
      '10판 제한을 트리에 저장했습니다.',
      '검증 모드 열기',
      '기존 구현에서 새 기능의 동작을 검사합니다. 직접 피자를 담아 볼 수도 있습니다.',
    )
  } else if (!extra) {
    action(
      3,
      '테스트 추가',
      boundary,
      '테스트 추가',
      '이 예시를 테스트 코드로 저장합니다. 요구사항은 v3으로 유지됩니다.',
    )
  } else if (!result.boundaryResult) {
    action(
      4,
      '실행 대기',
      '10판 제한 테스트 2개를 저장했습니다.',
      '테스트하기',
      '별도 장바구니에서 두 조건을 함께 검사합니다.',
    )
  } else {
    action(
      4,
      '실패',
      result.reason,
      '실패한 테스트에 맞게 수정',
      '준비된 수정본에서 같은 테스트를 다시 실행합니다. 요구사항은 v3으로 유지됩니다.',
      true,
    )
  }
  view('tree')
}
function updateJourney(currentStep, failed) {
  const steps = document.querySelectorAll('.journey li')
  steps.forEach((li, i) => {
    const n = i + 1
    li.classList.toggle('complete', n < currentStep)
    li.classList.toggle('fail', n === currentStep && failed)
    li.setAttribute('aria-current', n === currentStep ? 'step' : 'false')
  })
}
$('#toggle').onclick = () => {
  verifying = !verifying
  render()
}
function reset() {
  versions = []
  verifying = false
  extra = false
  build = 2
  selected = 'count'
  collapsed = false
  addVersion(1)
  active.verification = '예시 시작 전 버전으로 검사 기록이 없습니다.'
  addVersion(2)
  readCart = shop($('#shop'), build, { pepperoni: 1 }, show)
  check()
  render()
}
$('#reset').onclick = reset
next.onclick = () => {
  if (active.number === 3 && build === 3) {
    view('history')
    $('.vhControls select').focus()
    return
  }
  selected = 'limit'
  collapsed = false
  if (active.number === 2) {
    addVersion(3)
    verifying = false
  } else if (!verifying) verifying = true
  else if (!extra) extra = true
  else if (!results().find((i) => i.id === 'limit').boundaryResult) check()
  else {
    build = 3
    const cart = readCart()
    readCart = shop(
      $('#shop'),
      build,
      {
        pepperoni: Math.min(cart.pepperoni || 0, 10),
        margherita: Math.min(cart.margherita || 0, 10),
      },
      show,
    )
    check()
  }
  render()
}
reset()
