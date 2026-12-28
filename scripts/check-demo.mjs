import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
const root = 'site-dist'
const headers = JSON.parse(readFileSync('vercel.json')).headers[0].headers
const types = {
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
  for (const width of [1440, 375, 320]) {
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
    const score = async (text) =>
      assert.equal(await page.locator('#score').innerText(), text)
    await score('v1 검증 1/5 · 20%')
    await page.locator('#draftDemo summary').click()
    await page.locator('#specPreview').click()
    assert.match(
      await page.locator('#specDoc').innerText(),
      /예매 버튼을 날짜 위로 옮긴다/,
    )
    assert.match(await page.locator('#specDoc').innerText(), /현재 상태인가요/)
    await checkWidth()
    await page.locator('#draftDemo summary').click()
    await checkWidth()
    assert.equal(
      await page
        .locator('#command')
        .evaluate((el) =>
          Math.round(
            el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
          ),
        ),
      2,
    )
    if (process.env.SCRATCH_DIR)
      await page.screenshot({
        path: join(process.env.SCRATCH_DIR, 'demo-' + width + '.png'),
        fullPage: true,
      })
    const atlas = page.locator('#atlas')
    const map = atlas.locator('svg')
    await atlas.getByText('선택', { exact: true }).click()
    await map.locator('[data-element="book"]').click()
    assert.equal(await atlas.locator('.im-item').count(), 2)
    await map.focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('=')
    if (width === 1440)
      await map.locator('[data-page="ticket"] [data-definition]').waitFor()
    await atlas.locator('.im-item[data-id="move"] .im-primary').click()
    assert.match(
      await atlas.locator('.im-item[data-id="move"]').innerText(),
      /실패/,
    )
    await atlas.getByText('전체', { exact: true }).click()
    if (width < 500) {
      assert.equal(await atlas.getAttribute('data-level'), 'overview')
      await map.locator('[data-page="ticket"] [data-handle]').dblclick()
      assert.equal(await atlas.getAttribute('data-level'), 'screen')
    }
    await checkWidth()
    const choose = (i) => page.locator('#choices button').nth(i).click()
    await page.locator('#verify').click()
    assert.match(await page.locator('#results').innerText(), /실패/)
    for (let i = 1; i <= 3; i++) {
      await choose(i)
      await page.locator('#apply').click()
      await score('v' + (i + 1) + ' 검증 1/5 · 20%')
      await checkWidth()
    }
    for (let i = 0; i < 5; i++) {
      await choose(i)
      await page.locator('#verify').click()
    }
    await score('v4 검증 5/5 · 100%')
    await page.locator('#approve').click()
    assert.match(await page.locator('#counts').innerText(), /승인 1/)
    await page.locator('#compare').click()
    await score('v3 검증 1/5 · 20%')
    assert.ok(await page.locator('#verify').isDisabled())
    await page.locator('#compare').click()
    await score('v4 검증 5/5 · 100%')
    await page.locator('#history button').first().click()
    assert.equal(await page.locator('#seats').isVisible(), false)
    await page.locator('#reset').click()
    await choose(2)
    await page.locator('#apply').click()
    await score('v2 검증 1/5 · 20%')
    assert.match(await page.locator('#results').innerText(), /42석/)
    await page.locator('.import summary').click()
    assert.match(await page.locator('#brief').innerText(), /예매하기/)
    await checkWidth()
    await page.locator('#seats').evaluate((el) => (el.hidden = true))
    await page.locator('#verify').click()
    await score('v2 검증 0/5 · 0%')
    await page.reload()
    await score('v1 검증 1/5 · 20%')
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width + 'px OK')
  }
  console.log('Demo QA', process.env.SCRATCH_DIR)
} finally {
  await browser.close()
  server.close()
}
