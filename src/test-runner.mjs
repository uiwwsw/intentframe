// The model supplies data only. Never evaluate model-supplied JS, selectors or URLs.
const arity = {
  click: 1,
  fill: 2,
  show: 1,
  appears: 1,
  above: 2,
  disabled: 1,
  reload: 0,
  back: 0,
  offline: 0,
}
export function validSteps(steps) {
  return (
    Array.isArray(steps) &&
    steps.length > 0 &&
    steps.length <= 10 &&
    steps.every(
      (step, index) =>
        Array.isArray(step) &&
        (step[0] !== 'appears' || steps[index - 1]?.[0] === 'click') &&
        Object.hasOwn(arity, step[0]) &&
        typeof step[0] === 'string' &&
        step.length === 1 + arity[step[0]] &&
        step
          .slice(1)
          .every(
            (s) =>
              typeof s === 'string' &&
              s.trim() &&
              s.length <= 160 &&
              !s.includes('\0'),
          ),
    ) &&
    ['show', 'appears', 'above', 'disabled'].includes(steps.at(-1)[0])
  )
}

export async function checkSteps(
  browser,
  target,
  viewport,
  steps,
  record,
  isolatedStore = false,
) {
  if (!validSteps(steps)) throw Error('지원하지 않는 검증 명령')
  const page = await browser.newPage({
    viewport,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  let blocked = false,
    step,
    error
  const origin = new URL(target).origin
  try {
    page.setDefaultTimeout(3000)
    page.on('pageerror', (e) => (error = e.message))
    await page.context().routeWebSocket('**/*', (socket) => socket.close())
    await page.context().route('**/*', (route) => {
      const r = route.request()
      if (
        new URL(r.url()).origin === origin &&
        (['GET', 'HEAD'].includes(r.method()) ||
          (isolatedStore &&
            r.method() === 'POST' &&
            r.url() === origin + '/__intentframe/store'))
      )
        return route.continue()
      blocked = true
      return route.abort()
    })
    const response = await page.goto(target, { timeout: 15000 })
    if (!response?.ok())
      return { status: 'blocked', reason: '검증 화면을 열 수 없습니다.' }
    const text = (name) =>
      page.getByText(name, { exact: true }).filter({ visible: true })
    const button = (name) => page.getByRole('button', { name, exact: true })
    for (const [index, current] of steps.entries()) {
      step = current
      const [op, a, b] = step
      if (op === 'click') {
        const next = steps[index + 1]
        if (next?.[0] === 'appears' && (await text(next[1]).count()))
          throw Error('클릭 전부터 결과가 표시됨')
        const target = button(a)
          .or(page.getByRole('link', { name: a, exact: true }))
          .filter({ visible: true })
        await target.click()
      }
      if (op === 'fill') await page.getByLabel(a, { exact: true }).fill(b)
      if (op === 'offline') await page.context().setOffline(true)
      if (op === 'reload') await page.reload()
      if (op === 'back') {
        await page.goto('about:blank')
        await page.goBack()
      }
      if (op === 'show' || op === 'appears')
        await text(a).waitFor({ state: 'visible' })
      if (op === 'disabled' && !(await button(a).isDisabled()))
        throw Error('버튼 활성화됨')
      if (op === 'above') {
        const first = await text(a).boundingBox(),
          second = await text(b).boundingBox()
        if (!first || !second || first.y + first.height > second.y)
          throw Error('요소 순서 불일치')
      }
    }
    if (error) throw Error(error)
    return blocked
      ? { status: 'blocked', reason: '격리 환경에서 네트워크 요청 차단' }
      : { status: 'pass' }
  } catch (e) {
    return {
      status: blocked || !step ? 'blocked' : 'fail',
      reason: blocked
        ? '외부 요청 차단'
        : JSON.stringify(step) + ' · ' + e.message.split('\n')[0].slice(0, 180),
    }
  } finally {
    try {
      if (record && !page.isClosed()) {
        const image = await page
          .screenshot({ animations: 'disabled', timeout: 3000 })
          .catch(() => null)
        if (image) record(image)
      }
    } finally {
      await page.close()
    }
  }
}
