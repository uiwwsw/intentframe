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
    await score('v1 검증 1/1 · 100%')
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
    for (let i = 2; i <= 4; i++) {
      await page.locator('#apply').click()
      await score('v' + i + ' 검증 ' + i + '/' + i + ' · 100%')
      await checkWidth()
    }
    assert.equal(await page.locator('#apply').isDisabled(), true)
    assert.equal(await page.locator('#seats').isVisible(), true)
    await page.locator('#compare').click()
    await score('v3 검증 3/3 · 100%')
    await page.locator('#compare').click()
    await score('v4 검증 4/4 · 100%')
    await page.locator('#history button').last().click()
    assert.equal(await page.locator('#seats').isVisible(), false)
    await page.locator('#reset').click()
    await page.locator('#choices button').nth(1).click()
    await page.locator('#apply').click()
    await score('v2 검증 2/2 · 100%')
    await page.locator('#checks summary').click()
    assert.match(await page.locator('#results').innerText(), /42석/)
    await page.locator('.import summary').click()
    assert.match(await page.locator('#brief').innerText(), /예매하기/)
    await page.locator('#install').scrollIntoViewIfNeeded()
    await checkWidth()
    await page.locator('#seats').evaluate((el) => (el.hidden = true))
    await page.evaluate(() => dispatchEvent(new Event('resize')))
    await score('v2 검증 1/2 · 50%')
    await page.reload()
    await score('v1 검증 1/1 · 100%')
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width + 'px OK')
  }
  console.log('Demo QA', process.env.SCRATCH_DIR)
} finally {
  await browser.close()
  server.close()
}
