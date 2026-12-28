// Run with npm run test:studio on a machine with Chrome and access to npm.
import { spawn, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import {
  readFileSync,
  mkdirSync,
  appendFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const out = process.env.SCRATCH_DIR
const tmp = mkdtempSync(join(out || tmpdir(), 'studio-'))
const root = join(tmp, 'demo')
const run = (...args) => execFileSync(process.execPath, args, { cwd: root })
let browser, server, cli
async function launch(command) {
  cli = spawn(
    process.execPath,
    ['.intentframe/bin/intent.mjs', command, '--port', '0'],
    { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  return new Promise((ok, fail) => {
    cli.stdout.once('data', (s) => ok(s.toString().trim()))
    cli.once('exit', () => fail(Error(command + ' failed')))
  })
}
try {
  execFileSync(process.execPath, [resolve('bin/create.mjs'), root])
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund'],
    { cwd: root },
  )
  for (const cmd of ['dev', 'generate', 'preview', 'studio']) {
    assert.equal(
      JSON.parse(readFileSync(join(root, 'package.json'))).scripts[cmd],
      'node .intentframe/bin/intent.mjs ' + cmd,
    )
  }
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
  await page.locator('#next').waitFor()
  const save = async (name) => {
    if (out) await page.screenshot({ path: join(out, name + '.png') })
  }
  await page.getByText('구현하기', { exact: true }).waitFor()
  await save('overview')
  await page.locator('#tree button').last().click()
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
  await page.getByText('QA 다시 보기').waitFor()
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
  await page.goto(await launch('preview'))
  await page.getByText('Welcome to IntentFrame').waitFor()
  cli.kill()
  await page.goto(await launch('generate'))
  await page.locator('#attachments').waitFor()
  const png = readFileSync(join(root, 'routes/reference.png'))
  await page.locator('#attachments').setInputFiles(
    ['tablet@2x.png', 'small@4x.png'].map((name) => ({
      name,
      mimeType: 'image/png',
      buffer: png,
    })),
  )
  await page.waitForFunction(() =>
    document.querySelector('textarea').value.includes('small@4x.png'),
  )
  await page.locator('#kind').selectOption('plan')
  await page.locator('#attachments').setInputFiles({
    name: 'brief.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Keep next steps'),
  })
  await page.waitForFunction(() =>
    document.querySelector('textarea').value.includes('brief.txt'),
  )
  await page.locator('#save').click()
  await page.getByText(/저장 완료/).waitFor()
  await page.locator('#qaTab').click()
  assert.equal(await page.getByText('뷰포트').count(), 0)
  await page.locator('#captureAll').click()
  await page.getByText('모든 디자인 캡처 완료').waitFor({ timeout: 45000 })
  await page.locator('#design').selectOption({ index: 1 })
  await page.getByText('640 × 400').waitFor()
  await page.locator('#checks input:enabled').check()
  await page.getByText('검사 전체 66% (6/9)').waitFor()
  await page.locator('#design').selectOption({ index: 2 })
  await page.getByText('320 × 200').waitFor()
  assert.equal(await page.locator('#checks input:enabled').isChecked(), false)
  await page.locator('#homeTab').click()
  await page.locator('#next').waitFor()
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  await save('mobile')
  cli.kill()
  mkdirSync(join(root, 'routes/signin'))
  writeFileSync(join(root, 'routes/signin/page.md'), 'Sign in')
  // Isolate the test from all real providers.
  const mock = join(tmp, 'providers')
  mkdirSync(mock)
  writeFileSync(
    join(mock, 'codex'),
    `#!${process.execPath}
  const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
  if(input.fields.title[0]==='IntentFrame' && (process.argv.filter(x=>x==='--image').length!==3 || !Object.values(input.evidence).includes('Keep next steps')))process.exit(2)
  const files=Object.fromEntries(Object.entries(input.files).map(([file,text])=>[file,text||'<main>Signin</main>']))
  setTimeout(()=>console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify({files})}})),1200)
  `,
    { mode: 0o755 },
  )
  process.env.PATH = mock
  await page.goto(await launch('dev'))
  page.on('dialog', (d) => d.accept())
  await page.getByText('구현하기', { exact: true }).click()
  await page.getByText('일시정지', { exact: true }).click()
  await page.getByText('이어서 구현', { exact: true }).waitFor()
  cli.kill()
  await page.goto(await launch('dev'))
  await page.getByText('이어서 구현', { exact: true }).click()
  await page.getByText('QA 시작', { exact: true }).waitFor()
  const history = readFileSync(join(root, '.intentframe/usage.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(history.length, 2)
  assert.equal(new Set(history.map((r) => r.id)).size, 2)
  assert.ok(history.every((r) => r.applied))
  await page.getByText('QA 시작', { exact: true }).click()
  await page.locator('#qa').waitFor()
  assert.deepEqual(errors, [])
  console.log('Studio regression passed', out ?? '')
} finally {
  cli?.kill()
  await browser?.close()
  server?.close()
  rmSync(tmp, { recursive: true, force: true })
}
