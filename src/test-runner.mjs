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
  value: 2,
  count: 2,
  url: 1,
}
const COUNT_RE = /^(0|[1-9][0-9]{0,5})$/
const URL_RE = /^\/[^\0-\x1F\\]*$/ // / 로 시작, 제어문자·역슬래시 금지
const NO_DOUBLE_SLASH = /^\/(?!\/)/ // // 로 시작하지 않음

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
            (s, i) =>
              typeof s === 'string' &&
              s.trim() &&
              s.length <= 160 &&
              !s.includes('\0') &&
              (step[0] !== 'count' || i !== 1 || COUNT_RE.test(s)) &&
              (step[0] !== 'url' ||
                i !== 0 ||
                (URL_RE.test(s) && NO_DOUBLE_SLASH.test(s))),
          ),
    ) &&
    ['show', 'appears', 'above', 'disabled', 'value', 'count', 'url'].includes(
      steps.at(-1)[0],
    )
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
    page.on('response', (res) => {
      if (
        res.request().isNavigationRequest() &&
        res.frame() === page.mainFrame() &&
        res.status() >= 400
      )
        error = '페이지 이동 실패 · HTTP ' + res.status()
    })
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
    const initialDepth = await page.evaluate(() => history.length)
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
        if (error) throw Error(error)
      }
      if (op === 'fill') await page.getByLabel(a, { exact: true }).fill(b)
      if (op === 'offline') await page.context().setOffline(true)
      if (op === 'reload') await page.reload()
      if (op === 'back') {
        // Simulate leaving only when no previous app entry exists.
        if ((await page.evaluate(() => history.length)) <= initialDepth)
          await page.goto('about:blank')
        await page.goBack()
      }
      if (op === 'show' || op === 'appears')
        await text(a).first().waitFor({ state: 'visible' })
      if (op === 'disabled' && !(await button(a).isDisabled()))
        throw Error('버튼 활성화됨')
      if (op === 'above') {
        // Prefer a single shared live log when the same text is also mirrored in a summary.
        const log = page
          .getByRole('log')
          .filter({ has: text(a) })
          .filter({ has: text(b) })
        const scope = (await log.count()) === 1 ? log : page
        const first = await scope.locator(text(a)).boundingBox(),
          second = await scope.locator(text(b)).boundingBox()
        if (!first || !second || first.y + first.height > second.y)
          throw Error('요소 순서 불일치')
      }
      if (op === 'value') {
        const el = page.getByLabel(a, { exact: true })
        let val = await el.inputValue().catch(() => null)
        const deadline = Date.now() + 3000
        while (val !== b && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 80))
          val = await el.inputValue().catch(() => null)
        }
        if (val !== b) throw Error('값 불일치')
      }
      if (op === 'count') {
        const expected = Number(b)
        if (!Number.isInteger(expected) || expected < 0)
          throw Error('count는 0 이상 정수여야 합니다')
        let actual = await text(a).count()
        const deadline = Date.now() + 3000
        while (actual !== expected && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 80))
          actual = await text(a).count()
        }
        if (actual !== expected) throw Error('개수 불일치')
      }
      if (op === 'url') {
        if (!a.startsWith('/') || a.startsWith('//') || a.includes('\\'))
          throw Error('url은 로컬 상대 경로만 허용')
        let current = new URL(page.url())
        if (current.origin !== origin) throw Error('URL origin 불일치')
        const deadline = Date.now() + 3000
        while (
          current.pathname + current.search + current.hash !== a &&
          Date.now() < deadline
        ) {
          await new Promise((r) => setTimeout(r, 80))
          current = new URL(page.url())
          if (current.origin !== origin) throw Error('URL origin 불일치')
        }
        if (current.pathname + current.search + current.hash !== a)
          throw Error('URL 불일치')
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
