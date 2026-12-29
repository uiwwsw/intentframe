import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { implement, state, regression } from '../src/studio.mjs'
import { history } from '../src/history.mjs'
import { readContract } from '../src/contract.mjs'

const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'if-market-'))
const mock = join(tmp, 'provider.cjs')
const brief = '중고품을 등록하고 판매하는 중개사이트 만들어줘.'
const steps = [
  ['fill', '상품명', '중고 자전거'],
  ['click', '등록'],
  ['appears', '중고 자전거'],
  ['click', '상세 보기'],
  ['click', '판매 완료로 변경'],
  ['appears', '판매 완료'],
  ['reload'],
  ['show', '판매 완료'],
]
const markup = `<!doctype html><html lang="ko"><head><title>중고 장터</title></head><body>
<main><label>상품명<input id="product"></label><button id="save">등록</button>
<p id="listing"></p><a href="#detail">상세 보기</a>
<section id="detail" hidden><button id="sell">판매 완료로 변경</button></section><p id="status"></p></main>
<script>
addEventListener("load",async()=>{
const store=window.intentFrame.store
const el=id=>document.getElementById(id)
el("save").onclick=async()=>{await store.set("name",el("product").value);el("listing").textContent=el("product").value}
el("listing").textContent=await store.get("name")||""
el("status").textContent=await store.get("status")||""
document.querySelector("a").onclick=()=>{el("detail").hidden=false}
el("sell").onclick=async()=>{await store.set("status","판매 완료");el("status").textContent="판매 완료"}
})
</script></body></html>`
try {
  process.env.INTENTFRAME_CUSTOM_CLI = mock
  writeFileSync(
    mock,
    '#!' +
      process.execPath +
      '\n' +
      `
const p=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
const send=obj=>console.log(JSON.stringify(obj))
if(p.role==='plan'){
 const retry=p.task.includes("last plan lacked")
 send({items:p.verification.map(i=>({id:i.id,criteria:retry?[{title:"중고품 판매",steps:${JSON.stringify(steps)}}]:[]}))})
}else if(p.role==='review'){
 send({items:p.verification.map(i=>({id:i.id,status:'pass',reason:'테스트 결과 확인'}))})
}else{
 const files=p.files
 const html=${JSON.stringify(markup)}
 if(p.revisionRequest && !p.revisionRequest.message.includes('판매 완료'))process.exit(9)
 files['.intentframe/app/src/index.html']=p.revisionRequest?html:html.replace('await store.set("status","판매 완료");','')
 send({files})
}
`,
    { mode: 0o755 },
  )
  for (const driver of ['indexeddb', 'sqlite']) {
    const root = join(tmp, driver)
    execFileSync(process.execPath, [
      resolve('bin/create.mjs'),
      root,
      '--agent',
      'custom',
      '--database',
      driver,
    ])
    writeFileSync(join(root, 'routes/page.md'), brief)
    const result = await implement(root, 'routes', state(root, true).revision)
    assert.equal(result.problem, undefined, result.problem)
    const summaries = history(root, 'routes')
      .filter((x) => x.type === 'verification')
      .map((x) => x.summary)
      .reverse()
    console.log(
      driver,
      summaries.map((x) => [
        x.passed,
        x.total,
        x.reason,
        x.items.find((i) => i.status !== 'pass')?.reason,
      ]),
    )
    assert.deepEqual(
      summaries.map((x) => [x.passed, x.total, x.attempts, x.rounds]),
      [
        [1, 2, 0, 2],
        [2, 2, 1, 2],
      ],
    )
    const current = state(root, true)
    const page = current.nodes.find((n) => n.id === 'routes')
    assert.equal(page.verification.complete, true)
    assert.deepEqual(readContract(root, 'routes').tests[0].steps, steps)
    assert.equal((await regression(root, current, page)).pass, true)
    if (driver === 'indexeddb') {
      const count = () =>
        state(root).usage.filter((u) => u.role === 'implement').length
      const before = count()
      const verified = await implement(
        root,
        'routes',
        current.revision,
        undefined,
        { inspectFirst: true },
      )
      assert.deepEqual(verified.failures, [])
      assert.equal(count(), before)
    }
    assert.equal(existsSync(join(root, '.intentframe/data/app.sqlite')), false)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
