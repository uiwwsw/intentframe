import { revision } from './session.mjs'
import { briefs } from './briefs.mjs'
import { inspect, shop } from './shop.mjs'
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

let versions, active, build, readCart, selected, collapsed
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
      const [passed, reason] = inspect(id, build)
      return {
        id,
        text,
        expected,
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
  return [...byId.values()]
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
        mark.textContent = '!'
      }
      mark.setAttribute('aria-hidden', 'true')
      el('span', item.text, button)
      if (children.length) el('small', passed + '/' + total, button)
      button.setAttribute(
        'aria-label',
        item.text +
          ' · ' +
          (state === 'pass' ? '통과' : '실패') +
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
  const heading = el('div', '예상 결과', details)
  const retry = el('button', '다시 검사', heading)
  retry.onclick = () => {
    check(selected)
    view('tree')
    $('.proof button').focus()
    $('.proof small').textContent = '재검사 ' + $('.proof small').textContent
  }
  el('p', current.expected, details)
  const reason = el(
    'small',
    (current.status === 'pass' ? '통과' : '실패') + ' · ' + current.reason,
    details,
    current.status,
  )
  reason.setAttribute('role', 'status')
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
  const request = $('#request')
  request.replaceChildren()
  const hint = $('.action small')
  if (active.number === 2) {
    hint.textContent =
      '요청을 추가하면 기존 코드로 새 조건을 검사합니다. 이 데모는 AI를 호출하거나 주문을 전송하지 않습니다.'
    el('b', '1/3　새 요청', request)
    el('span', revision(3).request, request)
    next.textContent = '요구사항에 추가'
  } else {
    const done = build === 3
    hint.textContent = done
      ? '변경 이력에서 같은 요구사항을 두 버전에서 검사한 결과를 비교해 보세요.'
      : '별도 장바구니에서 검사했습니다. 수정 후 검증을 누르면 준비된 새 버전에서 같은 검사를 다시 실행합니다.'
    el(
      'b',
      done ? '3/3　수정 결과' : '2/3　실패 원인',
      request,
      done ? 'pass' : 'fail',
    )
    el('span', results().find((i) => i.id === 'limit').reason, request)
    next.textContent = done ? '변경 이력 보기' : '수정 후 검증'
  }
  view('tree')
}
function reset() {
  versions = []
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
  if (active.number === 2) addVersion(3)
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
  }
  selected = 'limit'
  collapsed = false
  check()
  render()
}
reset()
