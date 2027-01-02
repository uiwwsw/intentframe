import { zipSync, strToU8 } from 'fflate'
import { createServer } from 'node:http'
import { checkSteps } from '../src/test-runner.mjs'
import { studio, state } from '../src/studio.mjs'
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { versionsFor } from '../src/versions.mjs'
import { history } from '../src/history.mjs'
const base = mkdtempSync(join(tmpdir(), 'outline-'))
const root = join(base, 'site')
execFileSync(process.execPath, ['bin/create.mjs', root])
const code = `#!${process.execPath}
if(process.argv.includes('--help')||process.argv.includes('login')){console.log('Logged in using ChatGPT');process.exit(0)}
const p=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
const login={statement:'예약을 신청한다',expected:'예약 폼 표시',children:[{statement:'인원 선택',expected:'인원 선택 표시'},{statement:'예약 취소',expected:'취소 안내'}]}
const source=p.sourceManifest.find(m=>m.name.endsWith('booking.docx'))
if(source){
 if(!p.evidence[source.name]?.includes('인원 선택'))process.exit(44)
 login.children[0].refs=[{id:source.id,location:'document'}]
}
const help={statement:'도움말 열기',expected:'도움말 표시'}
let result
if(p.task.startsWith('Plan pages')&&p.verification[0].sources.some(s=>s.text==='주문 내역 페이지도 추가해줘')){
  if(p.verification[0].singlePage || !p.verification[0].occupied.includes('/help'))process.exit(31)
  result={items:[{path:'/orders',title:'주문 내역',items:[{statement:'주문 내역 조회',expected:'내 주문 목록 표시'}]},{path:'/',title:'예약',items:[{statement:'주문 내역 링크',expected:'목록으로 이동'}]}]}
}
else if(p.task.startsWith('Plan pages')&&p.verification[0].sources.some(s=>s.text==='좌석 색을 바꿔줘')){
  if(p.verification[0].sources.length!==1||p.verification[0].singlePage)process.exit(9)
  result={items:[{path:'/',title:'예약',items:[{statement:'좌석 색상 변경',expected:'파란 좌석 표시'}]}]}
}
else if(p.task.startsWith('Plan pages')&&p.verification[0].existing){
  if(p.verification[0].sources.length!==1||p.verification[0].sources[0].text!=='예약 시간 선택')process.exit(7)
  result={items:[{path:'/',title:'예약',items:[{statement:'예약 시간 선택',expected:'시간 목록 표시'}]}]}
}
else if(p.task.startsWith('Plan pages'))result={items:[{path:'/',title:'예약',items:[login]},{path:'/help',title:'도움말',items:[help]}]}
else if(p.task.startsWith('Split the selected'))result={items:[{statement:'인원 수 조절',expected:'인원 수 입력란이 보인다'}]}
else if(p.role==='plan'&&(p.verification[0]?.testRequest||p.verification[0]?.changeRequest)){
  const {id,testRequest=p.verification[0].changeRequest}=p.verification[0]
  if(testRequest==='예약 인원으로 이름 변경')result={items:[{id,kind:'rename',title:'예약 인원'}]}
  else if(testRequest==='대기자 수를 세 명으로')result={items:[{id,kind:'update',title:'대기자 수 제한',expected:'대기자는 세 명까지'}]}
  else if(testRequest==='대기 정책으로 묶어')result={items:[{id,kind:'parent',title:'대기 정책',expected:'대기 인원을 제한한다'}]}
  else if(testRequest==='대기자 제한을 추가해')result={items:[{id,kind:'detail',children:[{statement:'대기자 제한',expected:'대기자는 두 명까지'}]}]}
  else result={items:[{id,kind:'test',criteria:[{title:'다음 단계 버튼 확인',steps:[['count','Show Next Steps','1']]},{title:'예약 안내 문구 확인',steps:[['count','Show Next Steps','2']]}]}]}
}
else if(p.role==='implement'){
  if(p.outline&&![2,3].includes(p.outline.pages.length))process.exit(5)
  if(!p.outline&&(!p.implementationScope||p.verification.items.some(i=>i.origin==='outline')))process.exit(6)
  result={files:Object.fromEntries(Object.entries(p.files).map(([file,text])=>[file,text||'<main>도움말</main>']))}
  if(p.statePreview)result.features=p.verification.items.filter(i=>i.origin==='outline').map(i=>({id:i.id,url:'/?entry='+encodeURIComponent(i.id),label:'예약 항목 예시',seed:{reservations:[{count:2}]}}))
}else result={items:p.verification.map(i=>({id:i.id,status:'pass',reason:'test double',criteria:[]}))}
console.log(JSON.stringify({item:{type:'agent_message',text:JSON.stringify(result)}}))
`
writeFileSync(join(base, 'codex'), code, { mode: 0o755 })
const browser = await chromium.launch({ channel: 'chrome' })
process.env.PATH = base
const server = await studio(root, 0)
const page = await browser.newPage({ viewport: { width: 1260, height: 900 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
page.on('dialog', (d) => d.accept())
page.setDefaultTimeout(7000)
const loc = (s) => page.locator(s)
const read = () => state(root).nodes.find((p) => p.id === 'routes')
try {
  await page.goto('http://127.0.0.1:' + server.address().port)
  await loc('#editPage').click()
  // Long requests grow within a bounded dock. Editing back to a single
  // line must release the space, even after switching viewport sizes.
  for (const width of [390, 1260]) {
    await page.setViewportSize({ width, height: 900 })
    const request = loc('#request')
    await request.fill('예약')
    const initial = await request.boundingBox()
    assert.ok(initial.height <= 56)
    await request.fill('예약 시간 선택\n'.repeat(24))
    const expanded = await request.boundingBox()
    assert.ok(expanded.height > initial.height && expanded.height <= 160)
    const dock = await loc('#requestDock').boundingBox()
    assert.ok(dock.x >= 0 && dock.x + dock.width <= width)
    assert.ok(dock.y + dock.height <= (await loc('#footer').boundingBox()).y)
    await request.fill('예약')
    assert.equal((await request.boundingBox()).height, initial.height)
  }
  const url = 'https://example.org/brief?id=2&mode=mobile'
  await loc('#request').fill(url)
  await loc('#save').click()
  await loc('#message').filter({ hasText: '저장 완료' }).waitFor()
  await page.reload()
  await loc('#editPage').click()
  assert.equal(await loc('#request').inputValue(), url)
  assert.equal(await loc('#linked a').getAttribute('href'), url)
  await loc('#request').fill('')
  assert.equal(await loc('#extract,#planPages,#filesByRole').count(), 0)
  assert.match(await loc('#request').getAttribute('placeholder'), /드래그/)
  await loc('#request').evaluate((el) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(
      new File(['예약 요청'], 'drop.txt', { type: 'text/plain' }),
    )
    el.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }),
    )
  })
  await page.getByLabel('drop.txt 연결 해제').click()
  const png = await page.screenshot()
  await loc('#attachments').setInputFiles([
    { name: '화면.png', mimeType: 'image/png', buffer: png },
    {
      name: 'notes.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('예약 기능'),
    },
    {
      name: '원본.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('pdf fixture'),
    },
  ])
  await loc('#linked').getByText('원본.pdf').waitFor()
  assert.doesNotMatch(
    await loc('#requestBox').innerText(),
    /기획서|디자인|요청 이미지/,
  )
  await loc('#advanced').click()
  await loc('#linked').getByText('비교 기준으로 사용').click()
  await loc('#advanced').click()
  await loc('#save').click()
  await loc('#message').filter({ hasText: '저장 완료' }).waitFor()
  assert.equal(await loc('#request').inputValue(), '')
  assert.equal(read().designs.length, 1)
  assert.equal(read().resources.filter((r) => r.key === 'plan').length, 2)
  await loc('#advanced').click()
  await loc('#linked').getByText('비교 기준 해제').click()
  await loc('#linked').getByText('비교 기준으로 사용').waitFor()
  await loc('#advanced').click()
  for (const name of ['화면.png', 'notes.md', '원본.pdf'])
    await page.getByLabel(name + ' 연결 해제').click()
  const seed = '예약을 신청하고 도움말을 볼 수 있는 사이트'
  await loc('#attachments').setInputFiles({
    name: 'booking.docx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(
      zipSync({
        'word/document.xml': strToU8('<w:p><w:t>인원 선택</w:t></w:p>'),
      }),
    ),
  })
  await loc('#linked').getByText('booking.docx').waitFor()
  await loc('#request').fill(seed)
  await loc('#run').click()
  await loc('#runOutline').waitFor()
  assert.equal(read().outline, undefined)
  assert.equal(existsSync(join(root, 'routes/help/page.md')), false)
  assert.ok(history(root, 'routes').some((r) => r.type === 'outline-proposal'))
  assert.ok(
    !history(root, 'routes').some(
      (r) => r.type === 'execution' && r.receipt.role === 'implement',
    ),
  )
  assert.equal(await loc('#modeQA').count(), 0)
  assert.ok(await loc('#pageRail #runOutline').isVisible())
  assert.equal(await loc('#outlineEditor').isVisible(), false)
  await loc('#proposalTree .branchTitle').first().click()
  await loc('#draftStatement').waitFor()
  const checks = loc('#proposalTree .branchCheck')
  await checks.nth(1).uncheck()
  await checks.nth(2).uncheck()
  await checks.nth(2).check()
  assert.equal(await checks.nth(1).isChecked(), false)
  assert.ok(await checks.first().evaluate((el) => el.indeterminate))
  await checks.nth(1).check()
  await loc('#runOutline').click()
  await loc('#headline[data-phase=running]').waitFor()
  await loc('#headline[data-phase=qa],#headline[data-phase=done]').waitFor({
    timeout: 50000,
  })
  assert.ok(existsSync(join(root, '.intentframe/app/src/help/index.html')))
  assert.ok(read().text.includes(seed))
  assert.equal(
    read().verification.items.filter((i) => i.origin === 'outline').length,
    3,
  )
  const before = read().verification.items.find((i) => i.text === '인원 선택')
  assert.match(before.refs[0].name, /booking\.docx$/)
  assert.equal(before.refs[0].location, 'document')
  await loc('.reqSelect').filter({ hasText: '인원 선택' }).first().click()
  await loc('#featureEntry').filter({ hasText: '예약 항목 예시' }).waitFor()
  await page.waitForFunction(
    (id) =>
      document
        .querySelector('#live')
        .src.endsWith('?entry=' + encodeURIComponent(id)),
    before.id,
  )
  await loc('#reqBack').click()
  await loc('#reqBack').waitFor({ state: 'hidden' })
  await loc('#editTree').click()
  const children = loc('#outlineEditor .branchChildren>.branch')
  await children.first().getByText('AI 세분화', { exact: true }).click()
  await loc('.branchChildren .branchChildren').waitFor()
  await children
    .first()
    .getByLabel('요구사항', { exact: true })
    .first()
    .fill('인원 변경')
  await loc('#outlineEditor article>.branch>.branchChildren>.branch')
    .last()
    .getByText('삭제', { exact: true })
    .click()
  for (const width of [1260, 390]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await loc('body').evaluate((e) => e.scrollWidth <= innerWidth))
    if (process.env.SCRATCH_DIR)
      await loc('#outline').screenshot({
        path: join(process.env.SCRATCH_DIR, 'outline-' + width + '.png'),
      })
  }
  await loc('#saveOutline').click()
  await loc('#message').filter({ hasText: '편집 기록' }).waitFor()
  const after = read()
  const modified = after.verification.items.find((i) => i.text === '인원 변경')
  assert.equal(modified.id, before.id)
  assert.ok(modified.version > before.version)
  assert.equal(
    after.outline.items[0].children[0].children[0].statement,
    '인원 수 조절',
  )
  assert.ok(!after.text.includes('예약 취소'))
  assert.ok(
    history(root, 'routes').some(
      (r) =>
        r.type === 'requirements' &&
        r.changes.some((c) => c.removed && c.text === '예약 취소'),
    ),
  )
  await loc('#togglePages').click()
  const versions = loc('#reqRail')
  await versions.getByRole('button', { name: '변경 이력' }).click()
  const selected = versions.getByLabel('볼 버전')
  const baseline = versions.getByLabel('비교 기준')
  await selected.waitFor()
  const latest = Number(await selected.inputValue())
  assert.equal(Number(await baseline.inputValue()), latest - 1)
  await versions.locator('.vh-edit').filter({ hasText: '인원 변경' }).waitFor()
  await versions
    .locator('.vh-remove')
    .filter({ hasText: '예약 취소' })
    .waitFor()
  await versions
    .locator('.vh-add')
    .filter({ hasText: '인원 수 조절' })
    .waitFor()
  await baseline.selectOption('1')
  assert.equal(await baseline.inputValue(), '1')
  await selected.selectOption(String(latest - 1))
  await versions
    .locator('li')
    .filter({ hasText: '예약 취소' })
    .first()
    .waitFor()
  assert.ok(!read().text.includes('예약 취소'))
  assert.ok(await versions.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await versions.getByRole('button', { name: '트리', exact: true }).click()
  await loc('#editPage').click()
  await loc('#request').fill(seed + '\n예약 시간 선택')
  await loc('#run').click()
  await loc('#runOutline').click()
  await loc('#headline[data-phase=running]').waitFor()
  await loc('#headline[data-phase=qa],#headline[data-phase=done]').waitFor({
    timeout: 45000,
  })
  await loc('#reqRail').waitFor()
  const rail = loc('#reqRail')
  await rail.getByRole('button', { name: '원문', exact: true }).click()
  await rail.getByText('예약 시간 선택', { exact: false }).first().waitFor()
  await rail.getByRole('button', { name: '트리', exact: true }).click()
  const child = rail.locator('.reqSelect').filter({ hasText: '인원 변경' })
  await child.click()
  await loc('#qaFile').filter({ hasText: '인원 변경' }).waitFor()
  await loc('#live').waitFor()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForFunction(() => {
    const frame = document.querySelector('#live').getBoundingClientRect()
    const input = document.querySelector('.feedback').getBoundingClientRect()
    return frame.height >= 320 && frame.bottom <= input.top
  })
  await page.setViewportSize({ width: 1260, height: 900 })
  await loc('#reqBack').click()
  const fold = rail.locator('.reqExpand').first()
  assert.equal(await fold.getAttribute('aria-expanded'), 'true')
  assert.ok((await fold.boundingBox()).width >= 24)
  const openAngle = await fold.evaluate(
    (el) => getComputedStyle(el, '::before').transform,
  )
  await fold.click()
  assert.equal(await fold.getAttribute('aria-expanded'), 'false')
  assert.notEqual(
    await fold.evaluate((el) => getComputedStyle(el, '::before').transform),
    openAngle,
  )
  assert.equal(await child.isVisible(), false)
  await fold.click()
  await child.waitFor()
  await loc('#editTree').click()
  const moved = loc('#outlineEditor article>.branch').nth(1)
  await moved.locator('.move-up').first().click()
  assert.equal(
    await loc('#outlineEditor .branch input').first().inputValue(),
    '예약 시간 선택',
  )
  await loc('#outlineEditor .branch .move-down').first().click()
  await loc('#cancelOutline').click()
  const revised = read().outline.items
  assert.equal(revised.length, 2)
  assert.deepEqual(revised[0], after.outline.items[0])
  assert.equal(revised[1].statement, '예약 시간 선택')
  await loc('#live').waitFor()
  await loc('#requestText').fill('  좌석 색을 바꿔줘  ')
  await loc('#fix').click()
  await loc('#runOutline').click()
  await loc('#headline[data-phase=running]').waitFor()
  await loc('#headline[data-phase=qa],#headline[data-phase=done]').waitFor({
    timeout: 45000,
  })
  await page.reload()
  await loc('#live').waitFor()
  await loc('#showHistory').click()
  const entry = loc('.entry[data-kind="feedback"]').first()
  await entry.getByText('AI가 구체화한 세부 조건').waitFor()
  assert.match(await entry.innerText(), /파란 좌석 표시/)
  assert.match(await entry.innerText(), /반복 검사 2회/)
  const logs = history(root, 'routes')
  const feedback = logs.find((r) => r.type === 'feedback')
  assert.equal(feedback.message, '  좌석 색을 바꿔줘  ')
  assert.equal(feedback.file, 'routes/page.md')
  const related = logs.filter((r) => r.request === feedback.key)
  assert.equal(
    related.find((r) => r.type === 'outline-saved').addedItems.length,
    1,
  )
  const verified = related.find((r) => r.type === 'verification')
  assert.equal(verified.summary.rounds, 2)
  assert.notEqual(verified.firstRecords[0], verified.records[0])
  assert.deepEqual(read().outline.items.slice(0, -1), revised)
  const versionLog = versionsFor(root, read())
  const latestRequest = versionLog.at(-1)
  assert.equal(latestRequest.request, feedback.message)
  assert.equal(latestRequest.runs[0].key, verified.key)
  assert.ok(latestRequest.items.some((item) => item.text === '좌석 색상 변경'))
  const accepted = read().outline
  const original = read().text
  await loc('#requestText').fill('좌석 색을 바꿔줘')
  await loc('#fix').click()
  await loc('#message')
    .filter({ hasText: /이미 정리|중복/ })
    .waitFor({ timeout: 10000 })
  assert.equal(versionsFor(root, read()).length, versionLog.length)
  assert.deepEqual(read().outline, accepted)
  assert.equal(read().text, original)
  const retry = history(root, 'routes')
  assert.ok(
    retry.some(
      (r) =>
        r.type === 'reuse' &&
        r.request === retry.find((r) => r.type === 'feedback').key,
    ),
  )
  await loc('#requestText').fill('주문 내역 페이지도 추가해줘')
  await loc('#fix').click()
  await loc('#runOutline').click()
  await page.waitForFunction(() =>
    document.querySelector('#tree').innerText.includes('주문 내역'),
  )
  await loc('#headline[data-phase=running]').waitFor()
  await loc('#headline[data-phase=qa],#headline[data-phase=done]').waitFor({
    timeout: 45000,
  })
  assert.ok(existsSync(join(root, '.intentframe/app/src/orders/index.html')))
  assert.ok(
    readFileSync(join(root, 'routes/orders/page.md'), 'utf8').includes(
      '주문 내역 조회',
    ),
  )
  assert.deepEqual(read().outline.items.slice(0, -1), accepted.items)
  await loc('#requestText').fill('보존할 다음 요청')
  await loc('#newPlan').setInputFiles({
    name: 'draft.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('draft'),
  })
  const previous = read().outline
  const expected = structuredClone(previous)
  const first = expected.items[0].children[0]
  await rail
    .locator('.reqSelect')
    .filter({ hasText: first.statement })
    .first()
    .click()
  await loc('#editRequirement').click()
  assert.equal(await loc('#request').inputValue(), first.statement)
  assert.equal(await loc('textarea:visible').count(), 1)
  const editor = await loc('#request').boundingBox()
  assert.ok(
    editor.y + editor.height <= (await loc('#saveItem').boundingBox()).y,
  )
  await loc('#request').fill('저장하지 않을 내용')
  await loc('#cancelItem').click()
  assert.deepEqual(read().outline, previous)
  await loc('#editRequirement').click()
  first.statement = '인원은 네 명까지 변경'
  first.expected = '4명 초과 입력 불가'
  await loc('#request').fill(first.statement)
  await loc('#singleEdit [data-field=expected]').click()
  await loc('#request').fill(first.expected)
  await loc('#rerunItem').click()
  await loc('#message')
    .filter({ hasText: '선택한 항목의 실행 기록' })
    .waitFor({ timeout: 45000 })
  const lastImplementation = history(root, 'routes').find(
    (r) => r.type === 'execution' && r.receipt.role === 'implement',
  )
  assert.deepEqual(lastImplementation.receipt.scope, [
    read().verification.items.find((i) => i.text === first.statement).id,
  ])
  await rail.getByText(first.statement, { exact: true }).waitFor()
  await loc('#reqBack').click()
  assert.equal(await loc('#requestText').inputValue(), '보존할 다음 요청')
  assert.equal(
    await loc('#newPlan').evaluate((input) => input.files[0]?.name),
    'draft.md',
  )
  assert.deepEqual(read().outline, expected)
  assert.ok(read().text.includes(seed))
  await page.reload()
  await rail.getByText(first.statement, { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  const doc = read().text
  await rail
    .locator('.reqSelect')
    .filter({ hasText: first.statement })
    .first()
    .click()
  await loc('#qaFile').filter({ hasText: first.statement }).waitFor()
  await loc('#live').waitFor()
  assert.equal(await loc('#requestText').inputValue(), '')
  const initialVersions = versionsFor(root, read()).length
  const featureVersions = () =>
    read()
      .verification.items.filter((i) => i.origin === 'outline')
      .map((i) => [i.id, i.version])
  const beforeTests = featureVersions()
  assert.equal(await loc('.qaChild').count(), 0)
  await loc('#requestText').fill('구현 초안')
  await loc('#modeToggle').click()
  await loc('#runTests').waitFor()
  const review = loc('.reviewPanel')
  await review.locator('summary').first().click()
  await review.getByLabel('기획', { exact: true }).check()
  await review.getByLabel('개발', { exact: true }).check()
  await review.getByText('라벨 저장').click()
  await review
    .locator('summary')
    .first()
    .filter({ hasText: '기획 · 개발' })
    .waitFor()
  await page.getByLabel('라벨 필터', { exact: true }).selectOption('기획')
  await loc('.treeFilters input').fill('해당없음')
  await loc('#reqBody').getByText('일치하는 요구사항이 없습니다.').waitFor()
  await loc('.treeFilters input').fill('')
  await page.getByLabel('라벨 필터', { exact: true }).selectOption('')
  await review.locator('nav button').filter({ hasText: '디자인' }).click()
  await review.locator('summary').last().click()
  await review.locator('textarea').fill('버튼 여백 확인')
  await review.locator('details select').selectOption('manual')
  await review.getByText('의견 기록').click()
  await review
    .locator('summary')
    .last()
    .filter({ hasText: '디자인 검수 의견 1개' })
    .waitFor()
  await review.locator('nav button').filter({ hasText: '전체' }).click()
  assert.deepEqual(featureVersions(), beforeTests)
  assert.equal(await loc('#live').isVisible(), false)
  assert.equal(await loc('#requestText').inputValue(), '')
  await loc('#requestText').fill(
    '버튼이 하나만 있는지 검사하고 예약 안내 문구도 확인',
  )
  await loc('#fix').click()
  const childCase = loc('#qaTarget .qaChild[data-kind=required]')
  await childCase.first().waitFor({ timeout: 30000 })
  assert.ok(read().qaCases.every((c) => c.status === 'pending' && !c.result))
  assert.deepEqual(
    versionsFor(root, read())
      .at(-1)
      .tests.map((t) => t.status),
    ['pending', 'pending'],
  )
  assert.equal(read().text, doc)
  assert.deepEqual(featureVersions(), beforeTests)
  await loc('#runTests').click()
  await childCase.filter({ hasText: '통과' }).waitFor({ timeout: 60000 })
  await childCase.filter({ hasText: '실패' }).waitFor()
  assert.deepEqual(featureVersions(), beforeTests)
  assert.equal(versionsFor(root, read()).length, initialVersions)
  assert.ok(read().qaCases.every((c) => c.result.by === 'browser'))
  assert.deepEqual(
    versionsFor(root, read())
      .at(-1)
      .tests.map((t) => t.status)
      .sort(),
    ['fail', 'pass'],
  )
  const checked = () =>
    read().verification.items.find((i) => i.id === read().qaCases[0].item)
  assert.equal(checked().requiredTests.met, false)
  assert.equal(checked().approved, false)
  assert.equal(checked().eligible, false)
  assert.notEqual(checked().status, 'pass')
  assert.notEqual(checked().implementation, 'implemented')
  assert.equal(await childCase.count(), 2)
  await childCase.filter({ hasText: '예약 안내 문구 확인' }).click()
  await loc('#qaDecision').waitFor()
  assert.equal(await loc('#qaDecision button').count(), 0)
  assert.ok(await loc('#repairTests').isVisible())
  const success = read().qaCases.find((c) => c.status === 'pass')
  const failure = read().qaCases.find((c) => c.status === 'fail')
  const passedBox = loc('.testLine')
    .filter({ hasText: '다음 단계 버튼 확인' })
    .locator('input')
  const failedBox = loc('.testLine')
    .filter({ hasText: '예약 안내 문구 확인' })
    .locator('input')
  assert.equal(await passedBox.isChecked(), false)
  assert.equal(await failedBox.isChecked(), true)
  assert.match(await loc('#runTests').innerText(), /1개/)
  await loc('#runTests').click()
  await loc('#modeToggle:enabled').waitFor({ timeout: 60000 })
  const outcome = (key) => read().qaCases.find((c) => c.key === key).result
  assert.equal(outcome(success.key).key, success.result.key)
  assert.notEqual(outcome(failure.key).key, failure.result.key)
  assert.equal(await childCase.filter({ hasText: '통과' }).count(), 1)
  const lastFail = outcome(failure.key).key
  await failedBox.uncheck()
  assert.ok(await loc('#runTests').isDisabled())
  await passedBox.check()
  await loc('#runTests').click()
  await loc('#modeToggle:enabled').waitFor({ timeout: 60000 })
  assert.notEqual(outcome(success.key).key, success.result.key)
  assert.equal(outcome(failure.key).key, lastFail)
  assert.equal(checked().requiredTests.met, false)
  assert.equal(await passedBox.isChecked(), false)
  assert.equal(await failedBox.isChecked(), true)
  const beforeRepair = outcome(success.key).key
  await loc('#repairTests').click()
  await loc('#modeToggle:enabled').waitFor({ timeout: 90000 })
  const repair = history(root, 'routes').find((r) => r.type === 'verification')
  assert.equal(repair.summary.mode, 'fix')
  assert.notEqual(outcome(success.key).key, beforeRepair)
  assert.deepEqual(
    repair.summary.items.map((i) => i.id),
    [checked().id],
  )
  assert.deepEqual(featureVersions(), beforeTests)
  assert.equal(versionsFor(root, read()).length, initialVersions)
  await loc('#modeToggle').click()
  await loc('#live').waitFor()
  assert.equal(await loc('#requestText').inputValue(), '구현 초안')
  await loc('#reqBack').click()
  await loc('#reqBack').waitFor({ state: 'hidden' })
  assert.equal(await childCase.count(), 0)
  assert.equal(read().text, doc)
  assert.equal(await loc('#requestText').inputValue(), '보존할 다음 요청')
  await page.reload()
  await rail
    .locator('.reqSelect')
    .filter({ hasText: first.statement })
    .first()
    .click()
  await loc('#modeToggle').click()
  await childCase.filter({ hasText: '통과' }).waitFor()
  await childCase.filter({ hasText: '실패' }).waitFor()
  assert.equal(await childCase.count(), 2)
  const savedCases = read().qaCases
  assert.equal(savedCases.length, 2)
  for (const c of savedCases) {
    assert.equal(
      c.message,
      '버튼이 하나만 있는지 검사하고 예약 안내 문구도 확인',
    )
    assert.equal(c.result.caseKey, c.key)
    assert.equal(c.result.item, c.item)
    assert.ok(c.steps.length)
    if (
      read().settings.captureInteractions &&
      read().settings.capture &&
      state(root).recordFeatures
    )
      assert.ok(c.result.image)
  }
  assert.deepEqual(errors, [])
  const sendDetail = async (message) => {
    await loc('#requestText').fill(message)
    await loc('#fix').click()
  }
  await loc('#modeToggle').click()
  await loc('#live').waitFor()
  await sendDetail('예약 인원으로 이름 변경')
  await loc('#qaFile').filter({ hasText: '예약 인원' }).waitFor()
  assert.equal(await childCase.count(), 0)
  assert.equal(versionsFor(root, read()).length, initialVersions + 1)
  assert.deepEqual(
    featureVersions(),
    beforeTests.map(([id, v]) => [id, v + Number(id === checked().id)]),
  )
  await loc('#modeToggle').click()
  await childCase.first().waitFor()
  assert.equal(await childCase.count(), 2)
  assert.equal(await childCase.filter({ hasText: '재검사' }).count(), 2)
  await loc('#modeToggle').click()
  await loc('#live').waitFor()
  await sendDetail('대기자 제한을 추가해')
  const added = rail.locator('.reqSelect').filter({ hasText: '대기자 제한' })
  await added.waitFor()
  assert.doesNotMatch(
    await loc('#qaTarget').innerText(),
    /대기자 제한|하위 요구사항|문제 있음/,
  )
  assert.ok(await loc('#pageRail #implementPending').isVisible())
  const addedId = read().verification.items.find(
    (i) => i.text === '대기자 제한',
  ).id
  await loc('#implementPending').click()
  await loc('#implementPending:enabled').waitFor({
    state: 'attached',
    timeout: 45000,
  })
  assert.deepEqual(
    history(root, 'routes').find(
      (r) => r.type === 'execution' && r.receipt.role === 'implement',
    ).receipt.scope,
    [addedId],
  )
  await added.click()
  await loc('#modeToggle:enabled').waitFor()
  await sendDetail('대기자 수를 세 명으로')
  await loc('#qaFile').filter({ hasText: '대기자 수 제한' }).waitFor()
  assert.ok(read().pendingDetails.includes(addedId))
  await loc('#modeToggle:enabled').waitFor()
  await sendDetail('대기 정책으로 묶어')
  await rail.locator('.reqSelect').filter({ hasText: '대기 정책' }).waitFor()
  assert.equal(
    read().verification.items.find((i) => i.id === addedId).expected,
    '대기자는 세 명까지',
  )
  await loc('#deleteRequirement').click()
  await added.waitFor({ state: 'detached' })
  assert.ok(!read().text.includes('대기자 제한'))
  assert.deepEqual(
    read()
      .detailHistory.slice(0, 3)
      .map((e) => e.kind),
    ['delete', 'parent', 'update'],
  )
  assert.deepEqual(errors, [])
  const site = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/missing') return res.writeHead(404).end('Missing')
    if (req.url === '/detail') return res.end('<p>Detail</p>')
    res.end(
      '<p>Latest</p><div role="log"><p>First</p><p>Latest</p></div><a href="/detail">Open</a><a href="/missing">Broken</a>',
    )
  })
  await new Promise((done) => site.listen(0, '127.0.0.1', done))
  try {
    const check = (steps) =>
      checkSteps(
        browser,
        'http://127.0.0.1:' + site.address().port + '/',
        { width: 960, height: 720 },
        steps,
      )
    assert.equal(
      (
        await check([
          ['show', 'Latest'],
          ['above', 'First', 'Latest'],
          ['click', 'Open'],
          ['show', 'Detail'],
          ['back'],
          ['show', 'Latest'],
        ])
      ).status,
      'pass',
    )
    assert.equal((await check([['count', 'Latest', '1']])).status, 'fail')
    assert.match(
      (
        await check([
          ['click', 'Broken'],
          ['show', 'Missing'],
        ])
      ).reason,
      /HTTP 404/,
    )
  } finally {
    site.close()
  }
  writeFileSync(join(root, 'routes/resources/check.png'), png)
  writeFileSync(
    join(root, 'routes/page.md'),
    'design = ./resources/check.png\n' + read().text,
  )
  await page.reload()
  await loc('.reqSelect').filter({ hasText: '예약' }).first().click()
  await loc('#modeToggle').click()
  await review.locator('nav button').filter({ hasText: '디자인' }).click()
  await review.getByText('화면 캡처 및 비교').click()
  await review.getByText('나란히 보기').waitFor({ timeout: 30000 })
  await review.getByText('나란히 보기').click()
  await review.locator('figure img').waitFor()
  await review.getByText('겹쳐 보기').click()
  await review.locator('figure input').waitFor()
  assert.equal(await review.locator('figure img').count(), 2)
  assert.ok(
    history(root, 'routes').some(
      (r) =>
        r.type === 'comparison' && r.actual && r.pair && r.score.changed > 0,
    ),
  )
  assert.deepEqual(errors, [])
  console.log('Outline smoke passed')
} catch (e) {
  console.error(
    'UI',
    await loc('#message').innerText(),
    await loc('#summary').textContent(),
    await loc('#headline').innerText(),
  )
  throw e
} finally {
  server.close()
  await browser.close()
  rmSync(base, { recursive: true, force: true })
}
