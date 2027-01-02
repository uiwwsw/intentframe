import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { filterTree } from '../src/facets.mjs'
import { mountTree } from '../src/tree-ui.mjs'
import { requirementTree } from '../src/tree-model.mjs'

test('filter a folded requirement tree and restore its original state', async (t) => {
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome' })
  } catch (error) {
    if (!process.env.CI && /not found|doesn't exist/i.test(error.message))
      return t.skip('Chrome is not installed')
    throw error
  }
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 720 } })
  page.setDefaultTimeout(4000)
  await page.setContent(`
    <nav id="pageRail" style="width:252px"><section id="reqRail"></section></nav>
    <div id="reqDetail"></div><div id="qa" hidden></div>`)
  await page.addStyleTag({
    content: readFileSync(new URL('../src/tree.css', import.meta.url), 'utf8'),
  })
  await page.addScriptTag({
    content: [filterTree, mountTree, requirementTree].join('\n'),
  })
  await page.evaluate(() => {
    const draw = window.mountTree({
      $: (id) => document.getElementById(id),
      el(tag, text, parent) {
        const element = document.createElement(tag)
        element.textContent = text
        parent.append(element)
        return element
      },
      getQa: () => null,
      filterTree: window.filterTree,
      requirementTree: window.requirementTree,
    })
    const items = ['Cart', 'Pizza', 'Drink', 'Order'].map((text, id) => ({
      id: String(id),
      origin: 'outline',
      source: 'cart#' + id,
      text,
      status: ['pass', 'fail', 'pass', 'blocked'][id],
      stale: id === 2,
    }))
    draw({
      id: 'cart',
      file: 'cart',
      qa: true,
      outline: {
        items: [{ key: 0, children: [{ key: 1 }, { key: 2 }, { key: 3 }] }],
      },
      verification: { items },
    })
  })
  const fold = page.locator('button.reqExpand')
  const status = page.getByLabel('검증 상태 필터')
  const search = page.getByLabel('요구사항 검색')
  const rows = page.locator('.reqSelect')
  await fold.click()
  await status.selectOption('fail')
  assert.equal(await status.evaluate((s) => document.activeElement === s), true)
  assert.equal(await rows.count(), 2)
  assert.equal(await page.getByText('Pizza').isVisible(), true)
  assert.match(await page.getByRole('status').innerText(), /1/)
  await search.fill('no match')
  assert.equal(await rows.count(), 0)
  assert.equal(await page.getByText(/요청을 저장/).count(), 0)
  await page.getByRole('button', { name: '초기화' }).click()
  assert.equal(await search.evaluate((s) => document.activeElement === s), true)
  assert.equal(await rows.count(), 4)
  assert.equal(await fold.getAttribute('aria-expanded'), 'false')
  await status.selectOption('review')
  assert.equal(await rows.count(), 3)
  assert.match(await page.getByRole('status').innerText(), /2/)
  assert.equal(
    await page
      .locator('.treeFilters')
      .evaluate((bar) => bar.scrollWidth <= bar.clientWidth),
    true,
  )
})
