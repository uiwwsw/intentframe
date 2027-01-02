import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
const root = 'site-dist'
const headers = JSON.parse(readFileSync('vercel.json')).headers[0].headers
const types = {
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
}
const server = createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (!readdirSync(root).includes(file)) return res.writeHead(404).end()
  for (const { key, value } of headers) res.setHeader(key, value)
  res.setHeader(
    'Content-Type',
    (types[extname(file)] || 'text/plain') + '; charset=utf-8',
  )
  res.end(readFileSync(join(root, file)))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1440, 1024, 768, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('request', (req) => {
      if (new URL(req.url()).origin !== origin) errors.push(req.url())
    })
    await page.goto(origin)
    assert.equal(page.url(), origin + '/')
    assert.match(await page.title(), /^IntentFrame Studio/)
    await page.evaluate(() => document.fonts.ready)
    assert.ok(
      await page.evaluate(() =>
        [...document.fonts].some(
          (font) =>
            font.family.includes('IntentFrame Demo') &&
            font.status === 'loaded',
        ),
      ),
      'The demo web font must load on ' + process.platform,
    )
    const session = await page.context().newCDPSession(page)
    await session.send('DOM.enable')
    await session.send('CSS.enable')
    const { root: doc } = await session.send('DOM.getDocument')
    for (const selector of [
      'h1 span',
      '.lead',
      '.brand span',
      '.item[aria-pressed=true] > span:nth-child(2)',
      '#next',
    ]) {
      const { nodeId } = await session.send('DOM.querySelector', {
        nodeId: doc.nodeId,
        selector,
      })
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', {
        nodeId,
      })
      assert.ok(
        fonts.length && fonts.every((f) => f.isCustomFont),
        selector + ' used a system fallback ' + JSON.stringify(fonts),
      )
    }
    await session.detach()
    const checkWidth = async () =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      )
    const click = (s) => page.locator(s).click()
    const expectText = async (s, re) =>
      assert.match(await page.locator(s).innerText(), re)
    const shot = async (name) => {
      await checkWidth()
      if (process.env.SCRATCH_DIR)
        await page.screenshot({
          path: join(
            process.env.SCRATCH_DIR,
            'demo-' + width + '-' + name + '.png',
          ),
          fullPage: true,
        })
    }
    await expectText('h1', /요구사항을 실제 화면에서 검증/)
    await expectText('#request', /1\/5.*10판/s)
    const cta = await page.locator('#next').boundingBox()
    assert.ok(cta.y + cta.height <= Math.min(640, page.viewportSize().height))
    assert.equal(
      await page.locator('.guide a').first().getAttribute('href'),
      './studio.webp',
    )
    assert.equal(await page.locator('.mark svg').count(), 5)
    assert.deepEqual(
      await page
        .locator(
          'main, #shop, .shop, .node, .toolbar, .action, .line, .receipt',
        )
        .evaluateAll((nodes) =>
          nodes
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className),
        ),
      [],
    )
    await shot('intro')
    await expectText('.journey [aria-current=step]', /^요구사항$/)
    await expectText('.score', /5\/5/)
    assert.ok(
      await page.evaluate(() =>
        [...document.images].every((i) => i.naturalWidth > 0),
      ),
    )
    const commands = 'npm install -D @uiwwsw/intentframe\nnpx intent dev'
    assert.equal(await page.locator('code').textContent(), commands)
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => (window.copied = text) },
      }),
    )
    await click('#copy')
    assert.equal(await page.evaluate(() => window.copied), commands)
    await shot('start')
    const toggle = page.locator('.toggle')
    const chevron = toggle.locator('svg.chevron')
    const verifyChevron = async (open) => {
      assert.equal(await toggle.getAttribute('aria-expanded'), String(open))
      assert.equal((await toggle.textContent()).trim(), '')
      assert.equal(await chevron.getAttribute('aria-hidden'), 'true')
      const box = await toggle.boundingBox()
      const icon = await chevron.boundingBox()
      assert.ok(box.width >= 32 && box.height >= 32)
      assert.ok(icon.width >= 16 && icon.height >= 16)
      assert.ok(Math.abs(box.x + box.width / 2 - icon.x - icon.width / 2) < 1)
      assert.ok(Math.abs(box.y + box.height / 2 - icon.y - icon.height / 2) < 1)
      assert.equal(
        await chevron.evaluate(
          (el) => new DOMMatrix(getComputedStyle(el).transform).b,
        ),
        open ? 1 : 0,
      )
      assert.equal(await page.locator('.item').count(), open ? 5 : 2)
    }
    await toggle.hover()
    assert.equal(
      await toggle.evaluate((el) => getComputedStyle(el).textDecorationLine),
      'none',
    )
    await verifyChevron(true)
    await toggle.click()
    await verifyChevron(false)
    assert.equal(await page.locator('.item[aria-pressed=true]').count(), 1)
    await shot('collapsed')
    await page.keyboard.press('Enter')
    await verifyChevron(true)
    await page.keyboard.press('Space')
    await verifyChevron(false)
    await toggle.click()
    await verifyChevron(true)
    await click('[data-id="sum"]')
    await click('#toggle')
    await click('#testPanel button')
    await expectText('#testPanel', /통과.*52,000원/s)
    await click('#toggle')
    await click('article:first-child button:first-child')
    await expectText('dialog', /8조각/)
    await click('dialog button')
    await click('.stepper button:first-child')
    assert.equal(await page.locator('.receipt>button').isDisabled(), true)
    await click('[data-add="pepperoni"]')
    await click('.receipt>button')
    await expectText('dialog', /실제 주문/)
    await click('dialog button')
    await click('#next')
    await expectText('#version', /v3/)
    await expectText('#request', /2\/5/)
    await click('#next')
    assert.equal(await page.locator('.shop').isVisible(), false)
    await expectText('#request', /3\/5/)
    await click('#next')
    await expectText('#testPanel', /대기.*저장된 테스트 코드.*실행 기록 0회/s)
    await expectText('#version', /v3/)
    await expectText('.action small', /별도 장바구니/)
    await click('#next')
    await expectText('#testPanel', /실패.*11판/s)
    await expectText('.score', /5\/6/)
    await shot('failure')
    const failStep = page.locator('.journey li.fail[aria-current=step]')
    assert.equal(await failStep.count(), 1)
    await click('#toggle')
    await expectText('#build', /v2/)
    for (let i = 0; i < 10; i++) await click('.stepper button:last-child')
    await expectText('output', /^11$/)
    await click('[data-view="original"]')
    await click('#panel summary')
    await expectText('#panel pre', /intentframe:tree/)
    await checkWidth()
    await click('#next')
    await expectText('#next', /실패한 테스트에 맞게 수정/)
    await click('#next')
    await expectText('#testPanel', /통과.*실행 기록 2회/s)
    await expectText('#version', /v3/)
    await click('#toggle')
    await expectText('#build', /v3/)
    await expectText('.score', /6\/6/)
    await expectText('#request', /5\/5.*10판/s)
    await expectText('.action small', /변경 이력/)
    await shot('fixed')
    const fixedStep = page.locator('.journey li[aria-current=step]')
    assert.equal(await fixedStep.count(), 1)
    assert.equal(await fixedStep.innerText(), '결과')
    await expectText('output', /^10$/)
    assert.ok(await page.locator('.stepper button:last-child').isDisabled())
    assert.ok(await page.locator('[data-add="pepperoni"]').isDisabled())
    await click('[data-add="margherita"]')
    await expectText('.total', /196,000원/)
    await click('[data-row="pepperoni"] .stepper button:first-child')
    assert.ok(await page.locator('[data-add="pepperoni"]').isEnabled())
    await click('#next')
    await expectText('.vhHistory', /추가 1 · 수정 1/)
    await shot('history')
    await page.getByText('구현 및 검증 기록 · 2회').click()
    await page.locator('details[open] details summary:visible').last().click()
    await expectText('.vhHistory', /실패.*10판/)
    await page.getByLabel('비교 기준').selectOption('1')
    await expectText('.vhHistory', /추가 3/)
    await page.getByLabel('볼 버전').selectOption('1')
    await expectText('.vhHistory', /v1 전체 트리/)
    await checkWidth()
    await click('#reset')
    await expectText('.score', /5\/5/)
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Pizza demo OK at ' + width)
  }
} finally {
  await browser.close()
  server.close()
}
