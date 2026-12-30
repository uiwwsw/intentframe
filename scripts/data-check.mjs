import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { studio, state } from '../src/studio.mjs'
import { preview } from '../src/qa.mjs'
import assert from 'node:assert/strict'
const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'data-flow-'))
const root = join(tmp, 'demo')
execFileSync(process.execPath, [
  resolve('bin/create.mjs'),
  root,
  '--agent',
  'custom',
])
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1380, height: 920 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('dialog', (d) => d.accept())
page.setDefaultTimeout(9000)
const el = (s) => page.locator(s)
let server
try {
  for (const storage of ['auto', 'indexeddb']) {
    const dir = join(tmp, 'db-' + storage)
    execFileSync(process.execPath, [
      resolve('bin/create.mjs'),
      dir,
      '--database',
      storage,
    ])
    const live = await preview(dir, 'vanilla')
    try {
      await page.goto('http://127.0.0.1:' + live.port)
      await page.evaluate(() =>
        window.intentFrame.store.set('cart', [1, '피자']),
      )
      await page.reload()
      assert.deepEqual(
        await page.evaluate(() => window.intentFrame.store.get('cart')),
        [1, '피자'],
      )
      console.log(
        storage,
        'persisted',
        existsSync(join(dir, '.intentframe/data/app.sqlite')),
      )
    } finally {
      live.close()
    }
  }
  const mock = join(tmp, 'mock.cjs')
  process.env.INTENTFRAME_CUSTOM_CLI = mock
  mkdirSync(join(root, 'routes/help'))
  writeFileSync(join(root, 'routes/help/page.md'), '기존 도움말')
  writeFileSync(
    join(root, 'routes/page.md'),
    '메뉴를 확인한다.\n피자를 담는다.',
  )
  server = await studio(root, 0)
  await page.goto('http://127.0.0.1:' + server.address().port)
  await el('#cliWarning').waitFor()
  assert.equal(await el('#autoArrange').count(), 0)
  await el('#run').click()
  await el('#planState').filter({ hasText: '완료하지 못했습니다' }).waitFor()
  console.log('missing message', await el('#planState').innerText())
  writeFileSync(
    mock,
    '#!' +
      process.execPath +
      '\n' +
      `const p=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
if(p.delivery.runtime.database!=='sqlite')process.exit(5)
if(p.task.startsWith('Plan pages')){
if (!p.verification[0].occupied.includes('/help') || !p.implementationScope.startsWith('Plan every'))process.exit(6)
if(!p.task.includes('last response collapsed')){
console.log(JSON.stringify({items:[{path:'/',title:'주문',items:[{statement:'주문 서비스',expected:'가능'}]}]}));process.exit(0)
}
const reply={items:[{path:'/',title:'주문',items:[{statement:'피자 주문',expected:'주문 가능',children:[{statement:'메뉴 조회',expected:'목록 표시'},{statement:'주문 담기',expected:'담긴 수량 표시'}]}]}]}
console.log(String.fromCharCode(96).repeat(3)+'json'); console.log(JSON.stringify(reply)); console.log(String.fromCharCode(96).repeat(3))
}else if(p.role==='implement'){console.log(JSON.stringify({question:'의도된 테스트 종료'}))}
else console.log(JSON.stringify({items:p.verification.map(i=>({id:i.id,criteria:[]}))}))
`,
    { mode: 0o755 },
  )
  await el('#run').click()
  await el('#runOutline').waitFor()
  assert.equal(await el('#reqRail').isVisible(), false)
  await el('.branchCheck').nth(1).uncheck()
  await el('#runOutline').click()
  await el('.reqSelect').filter({ hasText: '주문 담기' }).waitFor()
  await el('#headline[data-phase=paused]').waitFor()
  console.log(
    'routes',
    state(root).nodes.map((x) => [x.id, x.outline?.items?.length]),
  )
  assert.ok(
    !readFileSync(join(root, 'routes/page.md'), 'utf8').includes('메뉴 조회'),
  )
  if (process.env.SCRATCH_DIR)
    await page.screenshot({ path: join(process.env.SCRATCH_DIR, 'multi.png') })
  await el('#tree button').filter({ hasText: '프로젝트 설정' }).click()
  await el('#projectOptions > summary').click()
  await el('#platform summary').click()
  await el('#infrastructure').selectOption('static')
  await el('#database').selectOption('indexeddb')
  await el('#save').click()
  await page
    .getByText(/저장 완료/)
    .first()
    .waitFor()
  assert.match(
    readFileSync(join(root, 'intent.md'), 'utf8'),
    /database = indexeddb/,
  )
  console.log('settings ok', errors)
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(
    errors,
    await el('#message')
      .textContent({ timeout: 500 })
      .catch(() => ''),
    await el('#planState')
      .textContent({ timeout: 500 })
      .catch(() => ''),
  )
  throw e
} finally {
  await browser.close()
  server?.close()
  rmSync(tmp, { recursive: true, force: true })
}
