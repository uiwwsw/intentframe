import { menu, cartTotal, adjust } from './session.mjs'
const money = (n) => n.toLocaleString('ko-KR') + '원'

function el(tag, parent, text = '', cls = '') {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}
function button(parent, text, action, label) {
  const node = el('button', parent, text)
  node.onclick = action
  if (label) node.setAttribute('aria-label', label)
  return node
}
function photo(parent, key, name) {
  const img = el('img', parent)
  img.src = key + '.jpg'
  img.alt = name
}

// The interactive checkout and the isolated checks below use the same controls.
export function shop(root, version, initial, show) {
  let cart = { ...initial }
  root.replaceChildren()
  const cards = new Map()
  for (const { key, name, price, description } of menu) {
    const card = el('article', root)
    card.dataset.key = key
    photo(card, key, name)
    el('h3', card, name)
    el('p', card, description)
    el('b', card, money(price))
    const actions = el('div', card)
    button(
      actions,
      '자세히 보기',
      () =>
        show(
          name,
          description +
            '로 만든 피자입니다. 한 판은 8조각이며 가격은 ' +
            money(price) +
            '입니다.',
        ),
      name + ' 자세히 보기',
    )
    const add = button(actions, '담기', () => change(key, 1), name + ' 담기')
    add.dataset.add = key
    cards.set(key, add)
  }
  const receipt = el('section', root, '', 'receipt')
  const title = el('h3', receipt)
  const icon = document.querySelector('#cartIcon').content.cloneNode(true)
  title.append(icon, '장바구니')
  const rows = el('div', receipt)
  const sum = el('div', receipt, '합계', 'total')
  const total = el('strong', sum)
  total.setAttribute('aria-live', 'polite')
  const order = button(receipt, '포장 주문하기', () =>
    show(
      '포장 주문 예시',
      menu
        .filter((m) => cart[m.key])
        .map((m) => m.name + ' ' + cart[m.key] + '판')
        .join(', ') +
        ' · ' +
        total.textContent +
        '\n체험 화면으로, 실제 주문과 결제는 진행되지 않습니다.',
    ),
  )
  const controls = new Map()
  function change(key, delta) {
    cart = adjust(cart, key, delta, version)
    refresh()
  }
  function refresh() {
    for (const { key, name, price } of menu) {
      const count = cart[key] || 0
      const atLimit = version >= 3 && count >= 10
      const add = cards.get(key)
      add.disabled = atLimit
      add.textContent = atLimit ? '10판 한도' : '담기'
      let line = controls.get(key)
      if (!count) {
        if (line?.contains(document.activeElement)) add.focus()
        line?.remove()
        controls.delete(key)
        continue
      }
      if (!line) {
        line = el('div', rows, '', 'line')
        line.dataset.row = key
        controls.set(key, line)
        photo(line, key, '')
        const desc = el('div', line, name)
        el('small', desc, money(price))
        const stepper = el('div', line, '', 'stepper')
        button(stepper, '−', () => change(key, -1), name + ' 줄이기')
        el('output', stepper)
        button(stepper, '+', () => change(key, 1), name + ' 늘리기')
      }
      line.querySelector('output').value = String(count)
      line.querySelector('button:last-child').disabled = atLimit
    }
    total.textContent = money(cartTotal(cart))
    order.disabled = !controls.size
    if (!controls.size) rows.textContent = '장바구니가 비어 있습니다.'
    else if (rows.firstChild?.nodeType === Node.TEXT_NODE)
      rows.firstChild.remove()
  }
  refresh()
  return () => ({ ...cart })
}

export function inspect(id, version) {
  const root = document.createElement('div')
  shop(root, version, {})
  const find = (s) => root.querySelector(s)
  const row = () => find('[data-row="pepperoni"]')
  const plus = () => row().querySelector('button:last-child')
  const minus = () => row().querySelector('button:first-child')
  const add = find('[data-add="pepperoni"]')
  const other = find('[data-add="margherita"]')
  const count = () => Number(row()?.querySelector('output').value || 0)
  if (id === 'menu') {
    const labels = [...root.querySelectorAll('article')]
      .map(
        (card) =>
          card.querySelector('h3').textContent +
          ' ' +
          card.querySelector('b').textContent,
      )
      .join(', ')
    return [
      labels === '페퍼로니 피자 18,000원, 마르게리타 피자 16,000원',
      labels,
    ]
  }
  add.click()
  if (id === 'cart')
    return [
      count() === 1 && row().textContent.includes('페퍼로니 피자'),
      '담기 후 페퍼로니 ' + count() + '판',
    ]
  if (id === 'sum') {
    add.click()
    other.click()
    const actual = find('.total strong').textContent
    return [
      actual === '52,000원',
      '페퍼로니 2판과 마르게리타 1판 합계 ' + actual,
    ]
  }
  if (id === 'count') {
    plus().click()
    const next = count()
    minus().click()
    return [
      next === 2 && count() === 1,
      '수량 1 → ' + next + ' → ' + count() + '판',
    ]
  }
  if (id === 'remove') {
    other.click()
    minus().click()
    const ok = !row() && !!find('[data-row="margherita"]')
    return [
      ok,
      ok
        ? '마지막 한 판을 빼자 마르게리타만 남았습니다.'
        : '삭제 후 남은 메뉴가 예상과 다릅니다.',
    ]
  }
  if (id !== 'limit') throw new Error('Unknown check')
  for (let i = 1; i < 10; i++) plus().click()
  const locked =
    plus().disabled && add.disabled && !minus().disabled && !other.disabled
  plus().click()
  const actual = count()
  if (actual !== 10)
    return [false, '10판에서 +를 누르자 ' + actual + '판이 담겼습니다.']
  add.click()
  other.click()
  const ok = locked && count() === 10 && !!find('[data-row="margherita"]')
  minus().click()
  const passed = ok && count() === 9 && !plus().disabled && !add.disabled
  return [
    passed,
    passed
      ? '10판에서 +와 담기가 잠기고 9판에서 다시 열렸습니다.'
      : '메뉴별 수량 제한이 예상과 다릅니다.',
  ]
}

export function inspectBoundary(version) {
  const root = document.createElement('div')
  shop(root, version, { pepperoni: 10 })
  const find = (s) => root.querySelector(s)
  const row = () => find('[data-row="pepperoni"]')
  const plus = () => row().querySelector('button:last-child')
  const minus = () => row().querySelector('button:first-child')
  const add = find('[data-add="pepperoni"]')
  const other = find('[data-add="margherita"]')
  const count = () => Number(row()?.querySelector('output').value || 0)

  add.click()
  if (count() !== 10) {
    return [
      false,
      '10판에서 담기 버튼을 눌렀으나 ' + count() + '판이 되었습니다.',
    ]
  }

  minus().click()
  if (count() !== 9 || plus().disabled || add.disabled) {
    return [
      false,
      '한 판을 뺐으나 담기/늘리기가 활성화되지 않았거나 수량이 ' +
        count() +
        '판입니다.',
    ]
  }

  add.click()
  if (count() !== 10 || !plus().disabled || !add.disabled) {
    return [
      false,
      '다시 담았으나 10판으로 잠기지 않았거나 수량이 ' + count() + '판입니다.',
    ]
  }

  other.click()
  const margheritaRow = find('[data-row="margherita"]')
  const margheritaCount = () =>
    Number(margheritaRow?.querySelector('output').value || 0)
  if (margheritaCount() !== 1) {
    return [
      false,
      '마르게리타 담기 후 수량이 ' + margheritaCount() + '판입니다.',
    ]
  }

  return [
    true,
    '페퍼로니 10판에서 담기가 차단되고, 9판에서 다시 열리며, 마르게리타는 독립적으로 동작합니다.',
  ]
}
