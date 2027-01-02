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
    '\ndesign = ./reference.png\nacceptance = Next steps 안내 표시\nscenario = Show Next Steps → Next Steps → Show Next Steps\n',
  )
  appendFileSync(
    join(root, '.intentframe/app/src/style.css'),
    'body{background:#f2f5ff}h1{color:#3530c6}',
  )
  run('.intentframe/bin/intent.mjs', 'sync', '--accept')
  server = await studio(root, 0)
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 } })
  page.setDefaultTimeout(12000)
  async function advancedRequests() {
    if (await page.locator('#note').isVisible()) return
    await page.locator('#editPage').click()
    await page.locator('#advanced').click()
    await page.locator('#file').click()
    await page.locator('#note').waitFor()
  }
  async function openTools() {
    await page.locator('#tryApp').waitFor()
    if (!(await page.locator('#qa').isVisible())) {
      await page.locator('#tryApp').click()
      await page.locator('#live').waitFor()
    }
    await page.locator('#qaTab').click()
  }
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
  for (const existing of [false, true]) {
    const dir = join(tmp, existing ? 'old' : 'fresh')
    mkdirSync(dir)
    const app = '<h1>Original</h1>'
    if (existing) writeFileSync(join(dir, 'index.html'), app)
    const setupServer = await studio(dir, 0)
    try {
      await page.goto('http://127.0.0.1:' + setupServer.address().port)
      assert.equal(await page.locator('#output').inputValue(), 'web')
      assert.equal(await page.locator('#projectAgent').isVisible(), false)
      await page.locator('#startOptions summary').first().click()
      await page.locator('#projectAgent').selectOption('gemini')
      await page.locator('#checkAgent').click()
      await page
        .locator('#agentHint')
        .filter({ hasText: 'Gemini CLI' })
        .waitFor()
      await page.locator('#projectAgent').selectOption('claude')
      await page.locator('#output').selectOption('mobile-web')
      await page.locator('#purpose').fill('공연 예매')
      if (existing) {
        const draft = page.locator('textarea[name="routes"]')
        assert.match(await draft.inputValue(), /Original/)
        await draft.fill(
          (await draft.inputValue()).replace(
            '## 요구사항',
            '## 요구사항\n- 이전 동작 유지',
          ),
        )
      }
      await page
        .getByText(existing ? 'Markdown으로 가져오기' : '시작하기', {
          exact: true,
        })
        .click()
      if (existing) await page.locator('#request').waitFor()
      if (existing)
        assert.match(
          readFileSync(join(dir, 'routes/page.md'), 'utf8'),
          /이전 동작 유지/,
        )
      if (!existing)
        await page
          .locator('#message')
          .filter({ hasText: '첫 요구사항' })
          .waitFor()
      await page.locator('#request').fill('첫 기능')
      await page.locator('#versionTools summary').click()
      await page.locator('#version').fill('1.1')
      await page.locator('#extend').click()
      await page.locator('#request').pressSequentially('agent = test')
      await page.locator('#save').click()
      await page.getByText(/저장 완료/).waitFor()
      await page.locator('#versions').click()
      await page
        .locator('#savedBriefs summary')
        .filter({ hasText: '저장한 내용' })
        .first()
        .click()
      await page
        .locator('#savedBriefs pre')
        .filter({ hasText: '[버전 1.1]' })
        .waitFor()
      if (existing) {
        assert.equal(readFileSync(join(dir, 'index.html'), 'utf8'), app)
        await page
          .locator('#tree button')
          .filter({ hasText: '프로젝트 설정' })
          .click()
        await page.locator('#work.projectFile #request').waitFor()
        const description =
          '지역 공연 예매\n## 공통 규칙\nagent = codex\n가격은 원 단위'
        await page.locator('#request').fill(description)
        await page.locator('#projectOptions summary').first().click()
        assert.equal(await page.locator('#output').inputValue(), 'mobile-web')
        assert.equal(await page.locator('#purpose').inputValue(), '공연 예매')
        assert.equal(await page.locator('#projectAgent').inputValue(), 'claude')
        await page.locator('#projectAgent').selectOption('gemini')
        await page.locator('#checkAgent').click()
        await page
          .locator('#agentHint')
          .filter({ hasText: 'Gemini CLI' })
          .waitFor()
        await page.locator('#output').selectOption('ios')
        await page.locator('#purpose').fill('공연 예매와 취소')
        await page.locator('#save').click()
        await page.locator('#prototype').waitFor()
        assert.equal(await page.locator('#request').inputValue(), description)
        assert.ok(
          readFileSync(join(dir, 'intent.md'), 'utf8').includes(description),
        )
        assert.match(
          readFileSync(join(dir, 'intent.md'), 'utf8'),
          /agent = gemini/,
        )
        assert.match(
          readFileSync(join(dir, 'intent.md'), 'utf8'),
          /output = ios\npurpose = 공연 예매와 취소/,
        )
        await page.locator('#advanced').click()
        assert.match(await page.locator('#text').inputValue(), /output = ios/)
        await page.locator('#advanced').click()
        await page.locator('#mcp summary').click()
        await page.waitForFunction(() =>
          document.querySelector('#mcpText').value.includes('mcpServers'),
        )
        assert.equal(
          JSON.parse(
            await page.locator('#mcpText').inputValue(),
          ).mcpServers.intentframe.args.at(-1),
          dir,
        )
      }
    } finally {
      setupServer.close()
    }
  }
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.locator('#next:visible,#run:visible').first().waitFor()
  const save = async (name) => {
    if (out) await page.screenshot({ path: join(out, name + '.png') })
  }
  await page
    .getByText('보내기', { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor()
  await save('overview')
  await page.locator('#tree button').last().click()
  await save('editor')
  assert.equal(await page.locator('#qa').isVisible(), false)
  assert.equal(await page.locator('#showOutput,#requestKind').count(), 0)
  await openTools()
  const toggle = page.getByRole('switch', { name: '기능별 캡처' })
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(), true)
  await toggle.uncheck()
  await page.getByText(/다음 캡처부터 기능별 기록 꺼짐/).waitFor()
  await page.reload()
  await openTools()
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(), false)
  assert.equal(await page.locator('#detailFeedback').count(), 0)
  await page.locator('#requestText').fill('예약 목록에 필터 추가')
  await advancedRequests()
  await page.locator('#note').click()
  await page
    .locator('#feedbackStatus')
    .filter({ hasText: '수정 요청을 기록했습니다.' })
    .waitFor()
  await page.locator('#actual').waitFor()
  const { history: records } = await load('history')
  const latestShot = () =>
    records(root, 'routes').find((r) => r.type === 'capture')
  const off = latestShot()
  const firstRequest = records(root, 'routes').find(
    (r) => r.type === 'feedback',
  )
  assert.equal(firstRequest.kind, 'feature')
  assert.equal(firstRequest.capture, off.key)
  assert.equal(firstRequest.before, off.actual)
  assert.ok(off.actual && off.pair && off.lifecycle.steps[0].pass)
  assert.equal(off.lifecycle.recordFeatures, false)
  assert.equal(off.returnImage, undefined)
  assert.equal(off.lifecycle.steps[0].image, undefined)
  assert.equal(off.lifecycle.steps[0].returnedImage, undefined)
  await toggle.check()
  await page.getByText(/다음 캡처부터 기능별 기록 켜짐/).waitFor()
  await page.locator('#capture').click()
  await page.locator('#capture:enabled').waitFor()
  const on = latestShot()
  assert.ok(
    on.returnImage &&
      on.lifecycle.steps[0].image &&
      on.lifecycle.steps[0].returnedImage,
  )
  assert.ok(records(root, 'routes').some((r) => r.key === off.key))
  assert.ok(
    on.lifecycle.elements.some((e) => e.label === 'Show Next Steps' && e.w > 0),
  )
  await page.locator('#showChecks').click()
  const atlas = page.locator('#atlas')
  await atlas.getByText('실제 화면', { exact: true }).click()
  await atlas.locator('svg image').waitFor()
  await atlas.getByText('와이어', { exact: true }).click()
  await atlas
    .locator('[data-element]')
    .filter({ hasText: 'Show Next Steps' })
    .first()
    .click()
  await atlas.getByText('수정 요청', { exact: true }).click()
  assert.match(
    await page.locator('#requestText').inputValue(),
    /Show Next Steps/,
  )
  await page.locator('#requestText').fill('')
  await page.locator('#proof summary').click()
  await page.getByText('기능별 캡처 꺼짐 · 검사 결과만 기록').first().waitFor()
  await page
    .getByRole('button', { name: 'Show Next Steps 재진입 후' })
    .first()
    .click()
  await page.locator('#events img:not([hidden])').first().waitFor()
  await page.locator('#proof summary').click()
  await page.getByText('전체 80% (4/5)').waitFor()
  await page.locator('#actual').waitFor()
  await page.getByText('진입 · 이탈 · 재진입 통과').waitFor()
  await page.locator('#actual').click()
  await page.locator('#requestText').fill('버튼 위치를 확인해 주세요')
  await advancedRequests()
  await page.locator('#note').click()
  await page.getByText('수정 요청을 기록했습니다.').first().waitFor()
  await page.locator('#proof summary').click()
  await page.locator('#events').getByText('버튼 위치를 확인해 주세요').waitFor()
  await page.locator('#proof summary').click()
  await page.locator('#side').click()
  await save('comparison')
  await page.locator('#overlay').click()
  await page.locator('#alpha').press('ArrowRight')
  await page.getByText('51%', { exact: true }).waitFor()
  await save('overlay')
  await page.locator('#side').click()
  await page.locator('#checks input:enabled').check()
  await page.getByText('전체 100% (5/5)').waitFor()
  await page.reload()
  // A manually checked acceptance line does not prove the rest of the brief.
  await page.locator('#headline[data-phase=qa]').waitFor()
  await page.locator('#showChecks').click()
  await page
    .locator('#requirementsProgress summary')
    .filter({ hasText: '0%' })
    .waitFor()
  await page.locator('#tree button').last().click()
  await page.locator('#editPage').click()
  await page.locator('#advanced').click()
  await page.locator('#run').waitFor()
  await page.getByLabel('추론 강도').selectOption('high')
  await page.waitForFunction(() =>
    document.querySelector('#text').value.includes('reasoning = high'),
  )
  await page.locator('#save').click()
  await page.getByText('전체 40% (2/5)').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await openTools()
  await page.locator('#capture').waitFor()
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  await page.goto(await launch('preview'))
  await page.getByText('Welcome to IntentFrame').waitFor()
  assert.deepEqual(
    await page.evaluate(async () => {
      const target = document.body.appendChild(
        document.createElement('section'),
      )
      const results = []
      for (const identity of ['a', 'a', 'b'])
        await window.intentFrame.load({
          target,
          identity,
          key: 'profile',
          load: async () => {
            results.push(target.textContent)
            return identity
          },
          render: (v, t) => (t.textContent = v),
        })
      window.intentFrame.reset()
      return [...results, target.textContent]
    }),
    ['', 'a', '', ''],
  )
  cli.kill()
  await page.goto(await launch('generate'))
  await page.locator('#attachments').waitFor()
  await save('request-editor')
  const png = readFileSync(join(root, 'routes/reference.png'))
  await page.locator('#attachments').setInputFiles(
    ['tablet@2x.png', 'small@4x.png'].map((name) => ({
      name,
      mimeType: 'image/png',
      buffer: png,
    })),
  )
  await page.waitForFunction(() =>
    document.querySelector('#text').value.includes('small@4x.png'),
  )
  await page.locator('#attachments').setInputFiles({
    name: 'brief.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Keep next steps\nShow Next Steps → Next Steps'),
  })
  await page.waitForFunction(() =>
    document.querySelector('#text').value.includes('brief.txt'),
  )
  await page.locator('#save').click()
  await page.getByText(/저장 완료/).waitFor()
  await page.locator('#linked button').filter({ hasText: 'brief.txt' }).click()
  await page
    .locator('#sourceBody')
    .getByText(/Keep next steps/)
    .waitFor()
  await page.locator('#closeSource').click()
  await openTools()
  assert.equal(await page.getByText('뷰포트').count(), 0)
  await page.locator('#captureAll').click()
  await page.getByText('모든 디자인 캡처 완료').waitFor({ timeout: 45000 })
  await page.locator('#design').selectOption({ index: 1 })
  await page.getByText('640 × 400').waitFor()
  await page.locator('#checks input:enabled').check()
  await page.locator('#togglePages').click()
  await page.getByText('검사 전체 66% (6/9)').waitFor()
  await page.locator('#togglePages').click()
  await page.locator('#design').selectOption({ index: 2 })
  await page.getByText('320 × 200').waitFor()
  assert.equal(await page.locator('#checks input:enabled').isChecked(), false)
  await openTools()
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  await page.locator('#file').evaluate((el) => {
    el.parentElement.open = false
  })
  await page.evaluate(() => window.scrollTo(0, 0))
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
  if(process.argv.includes('--help')||process.argv.includes('login')){console.log('Logged in using ChatGPT');process.exit(0)}
  const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
  if(input.task.startsWith('Plan pages')){
    if(input.page.includes('실패해도'))process.exit(4)
    console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify({items:[{title:'IntentFrame',path:'/',items:[{statement:'제목을 빨갛게',expected:'빨간 제목 표시'}]}]})}}));process.exit(0)
  }
  if(input.role==='plan'||input.role==='review'){
    const items=input.verification.map(({id})=>input.role==='review'
      ? {id,status:'pass',reason:'fixture reviewed'}
      : {id,criteria:[{title:'visible result',steps:input.page.trim()==='Sign in'?[['show','Signin']]:[]}]})
    console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify({items})}}))
    process.exit(0)
  }
  if(input.fields.title[0]==='IntentFrame' && (process.argv.filter(x=>x==='--image').length!==(input.revisionRequest?4:3) || !Object.values(input.evidence).some(x=>x.startsWith('Keep next steps'))))process.exit(2)
  const files=Object.fromEntries(Object.entries(input.files).map(([file,text])=>[file,text||'<main>Signin</main>']))
  if(!input.rendering)process.exit(3)
  if(input.page.trim()==='Sign in'){
    for(const f of Object.keys(files)) files[f]=input.revisionRequest?'<main>Signin</main>':'<main>Broken</main>'
  }else if(input.revisionRequest?.message?.includes('픽셀')){
    const css='.intentframe/app/src/style.css'
    files[css]=files[css].split('body{background:#f2f5ff}')[0]
  }else if(input.revisionRequest){
    if(!Object.values(input.evidence).includes('Show Next Steps → Next Steps'))process.exit(8)
    if(!input.revisionRequest.point || !input.page.includes('제목'))process.exit(4)
    files['.intentframe/app/src/style.css']+=' h1{color:red!important}'
  }
  setTimeout(()=>console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify({files})}})),1200)
  `,
    { mode: 0o755 },
  )
  process.env.PATH = mock
  await page.goto(await launch('dev'))
  page.on('dialog', (d) => d.accept())
  // Exercise the existing CLI queue with pre-authored specifications.
  await page.locator('#headline[data-phase=ready]').waitFor()
  assert.equal(await page.locator('#autoArrange').count(), 0)
  await page.evaluate(async () => {
    async function post(body) {
      const res = await fetch('/api', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Studio': document.querySelector('script[nonce]').nonce,
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw Error(await res.text())
      return res.json()
    }
    await post({
      action: 'start',
      execute: true,
      revision: (await post({ action: 'state' })).revision,
    })
  })
  await page.reload()
  await page
    .getByText('일시정지', { exact: true })
    .click()
    .catch(async (e) => {
      console.error(
        'Queue state',
        await page.locator('#headline').textContent(),
        await page.locator('#message').textContent(),
        await page.locator('#summary').textContent(),
      )
      throw e
    })
  await page
    .getByText('이어서 구현', { exact: true })
    .waitFor({ timeout: 45000 })
  cli.kill()
  await page.goto(await launch('dev'))
  await page.getByText('이어서 구현', { exact: true }).click()
  await page.locator('#headline[data-phase=qa]').waitFor({ timeout: 120000 })
  const history = readFileSync(join(root, '.intentframe/usage.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  // The welcome page returned empty steps and gets one limited coverage retry.
  assert.equal(history.filter((r) => r.role === 'plan').length, 3)
  assert.equal(history.filter((r) => r.role === 'review').length, 3)
  assert.equal(history.filter((r) => r.applied).length, 3)
  assert.equal(new Set(history.map((r) => r.id)).size, 2)
  assert.ok(
    history.filter((r) => r.role !== 'implement').every((r) => !r.applied),
  )
  const decisions = records(root, 'routes/signin')
    .filter((r) => r.type === 'verification')
    .map((r) => r.summary)
  assert.ok(decisions.some((r) => r.failed.length && r.attempts === 0))
  assert.ok(decisions.some((r) => r.complete && r.attempts === 1))
  const rerun = JSON.parse(
    run('.intentframe/bin/intent.mjs', 'test', 'routes/signin'),
  )
  assert.equal(rerun[0].pass, true)
  const verification = await page.locator('#requirementsProgress').count()
  assert.equal(verification, 1)
  assert.equal(await page.locator('#final').isVisible(), false)
  await page.locator('#qa').waitFor()
  await page.setViewportSize({ width: 1320, height: 920 })
  await page.locator('#live').waitFor()
  await page.locator('#tree button').filter({ hasText: 'IntentFrame' }).click()
  await page.locator('#live').waitFor()
  await page
    .getByText('1280 × 800', { exact: true })
    .waitFor({ state: 'attached' })
  assert.equal(await page.locator('#moreRequest').count(), 0)
  assert.equal(await page.locator('#note').isVisible(), false)
  await save('result')
  assert.ok(
    await page
      .locator('#fix')
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <=
          document.querySelector('footer').getBoundingClientRect().top,
      ),
  )
  await page.setViewportSize({ width: 375, height: 812 })
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  await save('result-mobile')
  await page.locator('#togglePages').waitFor({ state: 'visible' })
  await page.locator('#togglePages').click()
  await page.locator('#pageRail').waitFor({ state: 'visible' })
  await page.locator('#togglePages').click()
  await page.locator('#pageRail').waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 1320, height: 920 })
  await page.locator('#composeMore').click()
  assert.equal(await page.locator('textarea:visible').count(), 1)
  await page.locator('#requestText').fill('제목을 빨갛게 바꿔 주세요')
  await page.locator('#composeMore').click()
  const [external] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('#browserOpen').click(),
  ])
  await external.getByRole('button', { name: 'Show Next Steps' }).waitFor()
  await external.close()
  assert.equal(
    await page.locator('#requestText').inputValue(),
    '제목을 빨갛게 바꿔 주세요',
  )
  const live = page.frameLocator('#live')
  await live.getByRole('button', { name: 'Show Next Steps' }).click()
  await live.getByRole('heading', { name: 'Next Steps' }).waitFor()
  await save('live')
  await page.locator('#tryApp').click()
  await page.locator('#actual').click()
  await page.locator('#requestText').fill('제목을 빨갛게 바꿔 주세요')
  await page.locator('#newPlan').setInputFiles({
    name: '업데이트.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('Show Next Steps → Next Steps'),
  })
  await page.getByRole('button', { name: '업데이트.md 빼기' }).click()
  assert.equal(await page.locator('#planQueue button').count(), 0)
  await page.locator('#newPlan').setInputFiles({
    name: '업데이트.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('Show Next Steps → Next Steps'),
  })
  await page.locator('#requestText').fill('기획서와 제목 위치 검토')
  const priorBrief = readFileSync(join(root, 'routes/page.md'), 'utf8')
  await advancedRequests()
  await page.locator('#note').click()
  await page
    .locator('#feedbackStatus')
    .filter({ hasText: '수정 요청을 기록했습니다.' })
    .waitFor()
  assert.equal(readFileSync(join(root, 'routes/page.md'), 'utf8'), priorBrief)
  await page.reload()
  await openTools()
  await page.locator('#proof summary').first().click()
  await page.locator('#historyFilter').selectOption('pending')
  const pending = page
    .locator('.entry[data-kind="feedback"]')
    .filter({ hasText: '기획서와 제목 위치 검토' })
  await pending.getByText('추가 기획 · 보관 중').waitFor()
  await pending.getByRole('button', { name: '이어서 요청' }).click()
  await page.getByRole('button', { name: '업데이트.md 빼기' }).waitFor()
  assert.equal(await page.locator('#requestKind').count(), 0)
  assert.equal(
    await page.locator('#requestText').inputValue(),
    '기획서와 제목 위치 검토',
  )
  await page.locator('#historyFilter').selectOption('all')
  await page.locator('#proof summary').first().click()
  await page.locator('#requestText').fill('제목을 빨갛게 바꿔 주세요')
  await page.locator('#fix').click()
  await page.locator('#runOutline').click()
  await page.locator('#headline[data-phase=running]').waitFor()
  await page
    .locator('#headline[data-phase=qa],#headline[data-phase=done]')
    .waitFor({ timeout: 60000 })
  await page.reload()
  await openTools()
  await page.locator('#proof summary').click()
  await page
    .locator('#events')
    .getByText('제목을 빨갛게 바꿔 주세요', { exact: true })
    .waitFor()
  const card = page
    .locator('.entry[data-kind="feedback"]')
    .filter({ hasText: '제목을 빨갛게 바꿔 주세요' })
  await pending.getByText('추가 기획 · 실행 요청으로 연결됨').waitFor()
  await card.getByText(/이전 요청 /).waitFor()
  await card.getByRole('button', { name: '원본 요청 보기' }).click()
  assert.ok(await pending.evaluate((e) => e === document.activeElement))
  await pending.getByRole('button', { name: /^실행 요청 [a-f0-9]{8}/ }).click()
  assert.ok(await card.evaluate((e) => e === document.activeElement))
  await card.getByText(/기준 버전 .+ → 반영 버전/).waitFor()
  await card.getByRole('button', { name: '업데이트.md', exact: true }).waitFor()
  assert.match(
    readFileSync(join(root, 'routes/page.md'), 'utf8'),
    /requirements = 제목을 빨갛게/,
  )
  await card.getByText('Show Next Steps 클릭 후').first().waitFor()
  await card.getByText('재진입 화면').waitFor()
  await card.getByText('수정 전', { exact: true }).click()
  await card.locator('img').waitFor()
  const before = await card.locator('img').getAttribute('src')
  await card.getByText('수정 후', { exact: true }).click()
  await page.waitForFunction(
    (prev) => document.querySelector('.entry img:not([hidden])')?.src !== prev,
    before,
  )
  await card.getByText('시안과 결과', { exact: true }).click()
  await page.waitForFunction(
    () =>
      document.querySelector('.entry img:not([hidden])')?.naturalWidth === 2560,
  )
  await card.scrollIntoViewIfNeeded()
  await save('history')
  const comparison = card.getByRole('button', { name: '시안과 결과' })
  assert.equal(await comparison.getAttribute('aria-pressed'), 'true')
  await card.locator('.recordFiles').getByText('업데이트.md', { exact: true }).waitFor()
  await page.locator('#proof summary').click()
  await page.locator('#final summary').click()
  await page.locator('#test-pixels').check()
  await page.locator('#test-plan').check()
  await page.locator('#repeat').check()
  await page.locator('#capture').click()
  await page.waitForFunction(
    () =>
      !document.querySelector('#capture').disabled &&
      !document
        .querySelector('#message')
        .textContent.includes('검사하고 있습니다'),
    null,
    { timeout: 60000 },
  )
  await page
    .locator('#finalResult')
    .filter({ hasText: '픽셀 일치 · 기획서 통과' })
    .waitFor({ timeout: 15000 })
  await page.locator('#capture:enabled').waitFor()
  assert.equal(
    readFileSync(join(root, '.intentframe/usage.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
      .filter((r) => r.applied).length,
    5,
  )
  const pageFile = join(root, 'routes/page.md')
  const planRef = readFileSync(pageFile, 'utf8').match(
    /plan = (.*brief.txt)/,
  )[1]
  writeFileSync(join(root, 'routes', planRef), 'No executable scenario')
  appendFileSync(
    join(root, '.intentframe/app/src/style.css'),
    'h1{color:orange!important}',
  )
  appendFileSync(pageFile, '\nscenario = Show Next Steps → This is not shown\n')
  await page.reload()
  await openTools()
  await page.locator('#capture').click()
  await page.getByText('렌더링 확인 필요', { exact: true }).waitFor()
  await page.locator('#proof summary').click()
  await page
    .getByRole('button', { name: 'Show Next Steps 실패 화면' })
    .first()
    .waitFor()
  await page
    .getByText(/미통과 · Show Next Steps/)
    .first()
    .waitFor()
  assert.ok(
    await page
      .locator('#events')
      .getByText('제목을 빨갛게 바꿔 주세요', { exact: true })
      .isVisible(),
  )
  await page.locator('#proof summary').click()
  await page.locator('#final summary').click()
  for (const key of ['pixels', 'monkey', 'plan'])
    await page.locator('#test-' + key).check()
  await page.locator('#capture').click()
  await page.locator('#finalResult').filter({ hasText: '50/50 통과' }).waitFor()
  assert.match(await page.locator('#finalResult').innerText(), /기획서 미통과/)
  assert.match(await page.locator('#finalResult').innerText(), /픽셀 미통과/)
  await save('final')
  appendFileSync(pageFile, '\ncapture = false\n')
  await page.reload()
  await openTools()
  await page
    .locator('#requestHelp')
    .filter({ hasText: '캡처 없이 기록' })
    .waitFor()
  const last = latestShot().key
  await page.locator('#requestText').fill('캡처 없이 기록하는 요구사항')
  await advancedRequests()
  await page.locator('#note').click()
  await page
    .locator('#feedbackStatus')
    .filter({ hasText: '수정 요청을 기록했습니다.' })
    .waitFor()
  const savedNote = records(root, 'routes').find((r) => r.type === 'feedback')
  assert.equal(savedNote.before, undefined)
  assert.equal(latestShot().key, last)
  await page.locator('#requestText').fill('실패해도 남는 수정 요청')
  await page.locator('#fix').click()
  await page
    .locator('#feedbackStatus')
    .filter({ hasText: '요청 기록됨' })
    .waitFor()
  await page.reload()
  await openTools()
  await page.locator('#proof summary').first().click()
  await page
    .locator('.entry[data-kind="feedback"]')
    .filter({ hasText: '실패해도 남는 수정 요청' })
    .getByText('QA 수정 · 실행 실패')
    .waitFor()
  assert.match(
    readFileSync(pageFile, 'utf8'),
    /requirements = 실패해도 남는 수정 요청/,
  )
  assert.deepEqual(errors, [])
  const sample = join(root, 'scoped')
  execFileSync(process.execPath, [resolve('bin/create.mjs'), sample])
  const appFile = join(sample, '.intentframe/app/src/index.html')
  const content = readFileSync(appFile, 'utf8')
  writeFileSync(
    appFile,
    content.replace('</main>', '<button>Print</button></main>'),
  )
  writeFileSync(
    join(sample, 'routes/page.md'),
    'Show Next Steps → Next Steps\nrequirements = Keep navigation simple\n',
  )
  const scoped = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ['.intentframe/bin/intent.mjs', ...args], {
        cwd: sample,
      }),
    )
  const [first, second] = scoped('requirements')
  const checked = scoped('verify', first.id)
  assert.equal(checked.items[0].status, 'pass')
  assert.equal(checked.items.length, 1)
  assert.equal(
    records(sample, 'routes').filter((r) => r.type === 'start').length,
    0,
  )
  assert.ok(readFileSync(appFile, 'utf8').includes('Print'))
  const scopedStudio = await studio(sample, 0)
  try {
    await page.goto('http://127.0.0.1:' + scopedStudio.address().port)
    await page.locator('#showChecks').click()
    const row = page.locator('.reqItem').filter({ hasText: first.text }).first()
    await row.locator('summary').click()
    await row.getByText('변경 이력과 캡처').click()
    await row.locator('article button').first().click()
    await row.locator('article img').first().waitFor()
    await row.getByText('최종 승인').click()
    await page
      .locator('#message')
      .filter({ hasText: '검수 기록을 저장' })
      .waitFor()
    assert.equal(scoped('report').approved, 1)
    const handle = atlas.locator('[data-handle]').first()
    await handle.scrollIntoViewIfNeeded()
    const box = await handle.boundingBox()
    await page.mouse.move(box.x + 36, box.y + 21)
    await page.mouse.down()
    await page.mouse.move(box.x + 6, box.y + 51, { steps: 4 })
    await page.mouse.up()
    await atlas.getByText('배치를 저장했습니다.').waitFor()
    const map = JSON.parse(
      readFileSync(join(sample, '.intentframe/qa/map.json')),
    )
    assert.ok(map.positions.routes.x < 0)
    await atlas.locator('.im-item .im-elements summary').first().click()
    const connection = atlas.locator('.im-item select').first()
    await connection.selectOption({ index: 1 })
    await atlas.getByText('요구사항 연결을 저장했습니다.').waitFor()
    assert.equal(scoped('report').approved, 1)
    const other = page
      .locator('.reqItem')
      .filter({ hasText: second.text })
      .first()
    await other.locator('input[type=checkbox]').check()
    await page.getByText('선택 검증', { exact: true }).click()
    await page
      .locator('#message')
      .filter({ hasText: '선택 검증 결과' })
      .waitFor()
    assert.equal(scoped('report').approved, 1)
    assert.equal(
      scoped('history', second.id).find((r) => r.item).item.status,
      'unknown',
    )
    await row.locator('summary').click()
    await row.getByText('승인 취소').click()
    await page
      .locator('#message')
      .filter({ hasText: '검수 기록을 저장' })
      .waitFor()
    assert.equal(scoped('report').approved, 0)
    await page.locator('.candidateList summary').click()
    await page
      .locator('.candidateList')
      .getByText('등록', { exact: true })
      .click()
    await page.locator('.reqItem').filter({ hasText: 'Print' }).waitFor()
    assert.ok(
      readFileSync(join(sample, 'routes/page.md'), 'utf8').includes(
        'requirements = Print',
      ),
    )
    assert.equal(scoped('report').passed, 0)
    assert.equal(scoped('requirements')[0].stale, true)
    assert.equal(
      records(sample, 'routes').filter((r) => r.type === 'start').length,
      0,
    )
    writeFileSync(
      join(mock, 'codex'),
      `#!${process.execPath}
    if(process.argv.includes('--help')||process.argv.includes('login')){console.log('Logged in using ChatGPT');process.exit(0)}
    const p=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
    if(p.role==='implement'&&(!p.scope||p.verification.items.length!==1||p.verification.items[0].id!=='${first.id}'))process.exit(7)
    if(p.role==='review'&&p.verification.some(i=>i.id==='${first.id}')&&!p.capturedEvidence.some(e=>e.item==='${first.id}'))process.exit(8)
    const grouped=p.role==='plan'&&p.task.startsWith('Group requirements')
    const source=grouped&&p.verification.find(i=>i.origin==='image')
    if(grouped&&!p.imageSources.some(s=>s.role==='requirement'&&s.file===source.source))process.exit(9)
    const data=grouped?{items:[{source:source.id,title:'좌석 선택',items:[{statement:'다음 단계 표시',expected:'좌석 수를 볼 수 있다'},{statement:'선택 수량 표시',expected:'수량을 볼 수 있다'}]}]}:p.role==='implement'?{files:p.files}:{items:p.verification.map(i=>({id:i.id,status:'pass',reason:'ok',statement:'잔여 좌석을 표시한다.',expected:'구매 전 좌석 수 표시'}))}
    console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify(data)}}))
    `,
      { mode: 0o755 },
    )
    for (const mode of ['implement', 'fix']) {
      const itemResult = scoped(mode, first.id, '--execute')
      assert.equal(itemResult.items.length, 1)
      assert.equal(itemResult.items[0].status, 'pass')
    }
    assert.equal(
      scoped('history', first.id).filter((r) => r.type === 'scope').length,
      3,
    )
    await page.reload()
    await page.locator('#showChecks').click()
    const targeted = atlas
      .locator('.im-item')
      .filter({ hasText: first.text })
      .first()
    await targeted.getByText('AI 검수', { exact: true }).click()
    await page
      .locator('#message')
      .filter({ hasText: 'AI 검수 기록을 확인하세요.' })
      .waitFor()
    await targeted.getByText(/AI 검수 · ok · 기능 캡처/).waitFor()
    assert.equal(
      scoped('history', first.id).find((r) => r.item).item.reviewImages.length,
      1,
    )
    if (!(await page.locator('#qa').isVisible()))
      await page.locator('#tryApp').click()
    await page.locator('#requestText').fill('잔여 좌석을 보여줘')
    await page.locator('#newPlan').setInputFiles({
      name: 'plan.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# 현재 화면\n- 예매 버튼은 날짜 위에 있다'),
    })
    await advancedRequests()
    await page.locator('#organize').click()
    const draft = page
      .locator('#drafts article')
      .filter({ hasText: '잔여 좌석을 보여줘' })
    await draft.waitFor()
    assert.equal(
      await draft.getByLabel('정리본', { exact: true }).inputValue(),
      '잔여 좌석을 표시한다.',
    )
    await draft.locator('input[type=checkbox]').check()
    await page.getByText('선택 문장 AI 제안', { exact: true }).click()
    await draft.getByText(/AI 제안 ·/).waitFor()
    assert.equal(
      await draft.getByLabel('완료 조건').inputValue(),
      '구매 전 좌석 수 표시',
    )
    assert.equal(await draft.getByLabel('사용 방식').inputValue(), 'raw')
    await draft.getByLabel('완료 조건').fill('좌석 수가 보인다')
    const observation = page
      .locator('#drafts article')
      .filter({ hasText: '예매 버튼은 날짜 위에 있다' })
    await observation.getByLabel('사용 방식').selectOption('reference')
    await page.getByText('정리 내용 저장', { exact: true }).click()
    await page
      .locator('#message')
      .filter({ hasText: '원문과 정리 내용을 저장' })
      .waitFor()
    const updated = scoped('requirements')
    assert.ok(
      updated.some(
        (i) =>
          i.original === '잔여 좌석을 보여줘' &&
          i.expected === '좌석 수가 보인다' &&
          i.text === '잔여 좌석을 표시한다.',
      ),
    )
    assert.ok(!updated.some((i) => i.text.includes('날짜 위에 있다')))
    assert.ok(scoped('refine').some((i) => i.use === 'reference'))
    assert.ok(
      readFileSync(join(sample, 'routes/page.md'), 'utf8').includes(
        '잔여 좌석을 보여줘',
      ),
    )
    await page.locator('#editPage').click()
    await page.locator('#attachments').setInputFiles({
      name: '요청 원본.png',
      mimeType: 'image/png',
      buffer: png,
    })
    await page.locator('#linked').getByText('요청_원본.png').waitFor()
    await page.locator('#save').click()
    await page.locator('#message').filter({ hasText: '저장 완료' }).waitFor()
    await page.reload()
    await page.locator('#editPage').click()
    await page.locator('#linked').getByText('요청_원본.png').click()
    await page.waitForFunction(
      () => document.querySelector('#sourceBody img')?.naturalWidth > 0,
    )
    await page.locator('#closeSource').click()
    await page.locator('#versions').click()
    await page.locator('#savedBriefs summary').first().click()
    await page
      .locator('#savedBriefs details[open] button')
      .filter({ hasText: '요청_원본.png' })
      .click()
    await page.waitForFunction(
      () => document.querySelector('#sourceBody img')?.naturalWidth > 0,
    )
    await page.locator('#closeSource').click()
    const imageItem = scoped('requirements').find((r) => r.origin === 'image')
    assert.ok(imageItem.manual)
    assert.deepEqual(readFileSync(join(sample, imageItem.source)), png)
    assert.match(
      readFileSync(join(sample, 'routes/page.md'), 'utf8'),
      /requirements = !\[요청 이미지\]/,
    )
    await page
      .locator('#newPlan')
      .setInputFiles({ name: 'QA.png', mimeType: 'image/png', buffer: png })
    await advancedRequests()
    await page.locator('#note').click()
    await page
      .locator('#feedbackStatus')
      .filter({ hasText: '기록했습니다' })
      .waitFor()
    const note = records(sample, 'routes').find((r) => r.type === 'feedback')
    assert.ok(note.before && note.additions[0].image)
    assert.equal(note.additions[0].name, 'QA.png')
    await page.locator('#proof > summary').click()
    await page
      .locator('#events')
      .getByRole('button', { name: 'QA.png', exact: true })
      .first()
      .click()
    await page.waitForFunction(
      () => document.querySelector('#sourceBody img')?.naturalWidth > 0,
    )
    await page.locator('#closeSource').click()
    await page.locator('#newPlan').setInputFiles({
      name: '구매 요청.png',
      mimeType: 'image/png',
      buffer: Buffer.concat([png, Buffer.from('fixture')]),
    })
    await advancedRequests()
    await page.locator('#organize').click()
    await page
      .locator('#feedbackStatus')
      .filter({ hasText: '원문을 등록' })
      .waitFor()
    assert.equal(
      scoped('requirements').filter((r) => r.origin === 'image').length,
      2,
    )
    await page.locator('#editPage').click()
    // A checklist proposed by an older Studio version remains editable.
    const current = (await load('studio')).state(sample)
    const node = current.nodes.find((n) => n.id === 'routes')
    const spec = (await load('contract')).contractInput(
      sample,
      current.nodes[0],
      node,
    ).key
    const source = node.sources.find((i) => i.origin === 'image').id
    ;(await load('history')).event(sample, node.id, {
      type: 'breakdown',
      spec,
      version: node.qa.key,
      ...(await load('history')).brief(sample, current.nodes[0], node),
      groups: [
        {
          source,
          title: '좌석 선택',
          items: [
            { statement: '다음 단계 표시', expected: '좌석 수를 볼 수 있다' },
            { statement: '선택 수량 표시', expected: '수량을 볼 수 있다' },
          ],
        },
      ],
    })
    assert.equal(
      scoped('requirements').filter((i) => i.origin === 'detail').length,
      0,
    )
    await page.reload()
    await advancedRequests()
    const conditions = page.locator('#groupRows .condition')
    await conditions.first().waitFor()
    assert.equal(await conditions.count(), 2)
    await page
      .locator('#groupRows article>div:first-child input[type=checkbox]')
      .check()
    await conditions.last().locator('input[type=checkbox]').uncheck()
    await conditions
      .first()
      .locator('label input')
      .last()
      .fill('Show Next Steps → Next Steps')
    await page.locator('#applyGroups').click()
    await page.locator('#message').filter({ hasText: '선택 기록' }).waitFor()
    const details = scoped('requirements').filter((i) => i.origin === 'detail')
    assert.equal(details.length, 1)
    assert.equal(details[0].expected, 'Show Next Steps → Next Steps')
    assert.notEqual(details[0].status, 'pass')
    const doc = readFileSync(join(sample, 'routes/page.md'), 'utf8')
    assert.ok(doc.includes('좌석 선택') && !doc.includes('선택 수량 표시'))
    await page.locator('#editPage').click()
    await page.locator('#versions').click()
    await page
      .locator('#savedBriefs')
      .getByText('제외 · 선택 수량 표시', { exact: false })
      .waitFor({ state: 'attached' })
    const verified = scoped('verify', details[0].id)
    assert.equal(verified.items.length, 1)
    assert.equal(verified.items[0].status, 'pass')
    const report = execFileSync(
      process.execPath,
      ['.intentframe/bin/intent.mjs', 'report', '--markdown'],
      { cwd: sample, encoding: 'utf8' },
    )
    assert.match(report, /#### 좌석 선택\s+- \[x\] 다음 단계 표시/)
  } finally {
    scopedStudio.close()
  }
  assert.deepEqual(errors, [])
  console.log('Studio regression passed', out ?? '')
} finally {
  cli?.kill()
  await browser?.close()
  server?.close()
  rmSync(tmp, { recursive: true, force: true })
}
