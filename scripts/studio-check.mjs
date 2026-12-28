// Run with npm run test:studio on a machine with Chrome and access to npm.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { appendFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const out = process.env.SCRATCH_DIR
const tmp = mkdtempSync(join(out || tmpdir(), 'studio-'))
const root = join(tmp, 'demo')
const run = (...args) => execFileSync(process.execPath, args, { cwd: root })
let browser, server
try {
  execFileSync(process.execPath, [resolve('bin/create.mjs'), root])
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund'],
    { cwd: root },
  )
  const load = (name) =>
    import(pathToFileURL(join(root, '.intentframe/src/' + name + '.mjs')))
  const { studio } = await load('studio')
  const { capture } = await load('qa')
  const { chromium } = createRequire(join(root, 'package.json'))(
    'playwright-core',
  )
  writeFileSync(
    join(root, 'routes/reference.png'),
    await capture(root, 'vanilla', '/', 1280, 800),
  )
  appendFileSync(
    join(root, 'routes/page.md'),
    '\ndesign = ./reference.png\nacceptance = Next steps 안내 표시\n',
  )
  appendFileSync(
    join(root, '.intentframe/app/src/style.css'),
    'body{background:#f2f5ff}h1{color:#3530c6}',
  )
  run('.intentframe/bin/intent.mjs', 'sync', '--accept')
  server = await studio(root, 0)
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 } })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.getByText('전체 60% (3/5)').waitFor()
  const save = async (name) => {
    if (out) await page.screenshot({ path: join(out, name + '.png') })
  }
  await save('editor')
  await page.getByText('QA', { exact: true }).click()
  await page.locator('#designImage').waitFor()
  await page.locator('#capture').click()
  await page.getByText('전체 80% (4/5)').waitFor()
  await page.locator('#actual').waitFor()
  await save('comparison')
  await page.locator('#overlay').click()
  await page.locator('#alpha').press('ArrowRight')
  await page.getByText('51%', { exact: true }).waitFor()
  await save('overlay')
  await page.locator('#side').click()
  await page.locator('#checks input:enabled').check()
  await page.getByText('전체 100% (5/5)').waitFor()
  await page.reload()
  await page.getByText('전체 100% (5/5)').waitFor()
  await page.locator('#tree button').last().click()
  await page.locator('#run').waitFor()
  await page.getByLabel('추론 강도').selectOption('high')
  await page.waitForFunction(() =>
    document.querySelector('textarea').value.includes('reasoning = high'),
  )
  await page.locator('#save').click()
  await page.getByText('전체 40% (2/5)').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#qaTab').click()
  await page.locator('#capture').waitFor()
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  assert.deepEqual(errors, [])
  console.log('Studio regression passed', out ?? '')
} finally {
  await browser?.close()
  server?.close()
  rmSync(tmp, { recursive: true, force: true })
}
