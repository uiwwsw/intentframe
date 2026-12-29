import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
const root = 'site-dist'
const headers = JSON.parse(readFileSync('vercel.json')).headers[0].headers
const types = {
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
    await expectText('#request', /1\/3.*10판/s)
    const cta = await page.locator('#next').boundingBox()
    assert.ok(cta.y + cta.height <= Math.min(640, page.viewportSize().height))
    assert.equal(
      await page.locator('.guide a').first().getAttribute('href'),
      './studio.webp',
    )
    await shot('intro')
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
    await click('.toggle')
    assert.equal(await page.locator('.item').count(), 2)
    await click('.toggle')
    await click('[data-id="sum"]')
    await click('.proof button')
    await expectText('.proof', /재검사 통과.*52,000원/)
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
    await expectText('.score', /5\/6/)
    await expectText('.proof', /11판/)
    await expectText('#request', /2\/3.*11판/s)
    await expectText('.action small', /별도 장바구니/)
    await shot('failure')
    await expectText('#build', /v2/)
    for (let i = 0; i < 10; i++) await click('.stepper button:last-child')
    await expectText('output', /^11$/)
    await click('[data-view="original"]')
    await click('summary')
    await expectText('pre', /intentframe:tree/)
    await checkWidth()
    await click('#next')
    await expectText('#build', /v3/)
    await expectText('.score', /6\/6/)
    await expectText('#request', /3\/3.*10판/s)
    await expectText('.action small', /변경 이력/)
    await shot('fixed')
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
