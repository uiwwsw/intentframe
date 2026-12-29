export const menu = [
  {
    key: 'pepperoni',
    name: '페퍼로니 피자',
    price: 18000,
    description: '짭짤한 페퍼로니와 고소한 모차렐라',
  },
  {
    key: 'margherita',
    name: '마르게리타 피자',
    price: 16000,
    description: '산뜻한 토마토와 향긋한 생바질',
  },
]

export function revision(number) {
  const request = [
    '피자를 골라 장바구니에 담고 합계를 보여 줘.',
    '장바구니에서 수량을 바꾸고 0판이 되면 삭제해 줘.',
    '피자는 메뉴별로 10판까지만 담게 해줘.',
  ][number - 1]
  if (!request) throw new RangeError('Unknown revision')
  const item = (id, text, expected, children = []) => ({
    id,
    text,
    expected,
    children,
  })
  const children = [
    item(
      'sum',
      '합계를 확인한다',
      '모든 메뉴의 가격에 수량을 곱해 더한 금액이 표시된다.',
    ),
  ]
  if (number >= 2)
    children.push(
      item(
        'count',
        '수량을 변경한다',
        number === 3
          ? '10판 미만에서 +를 누르면 한 판 늘고, −를 누르면 한 판 줄어든다.'
          : '+를 누르면 한 판 늘고, −를 누르면 한 판 줄어든다.',
      ),
      item(
        'remove',
        '0판이면 삭제한다',
        '마지막 한 판을 빼면 해당 메뉴가 장바구니에서 사라진다.',
      ),
    )
  if (number === 3)
    children.push(
      item(
        'limit',
        '메뉴별로 10판까지 담는다',
        '10판이 되면 그 메뉴의 +와 담기만 비활성화된다.',
      ),
    )
  return {
    number,
    request,
    items: [
      item(
        'menu',
        '피자 메뉴를 확인한다',
        '두 메뉴의 이름과 가격이 모두 보인다.',
      ),
      item(
        'cart',
        '피자를 장바구니에 담는다',
        '담기를 누르면 선택한 피자가 장바구니에 나타난다.',
        children,
      ),
    ],
  }
}

export function cartTotal(cart) {
  return menu.reduce(
    (total, { key, price }) => total + price * (cart[key] || 0),
    0,
  )
}
export function adjust(cart, key, delta, version) {
  if (!menu.some((m) => m.key === key) || Math.abs(delta) !== 1)
    throw new RangeError('Invalid adjustment')
  return {
    ...cart,
    [key]: Math.max(
      0,
      Math.min(version >= 3 ? 10 : Infinity, (cart[key] || 0) + delta),
    ),
  }
}
