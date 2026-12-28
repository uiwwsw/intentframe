import { basename, dirname, join } from 'node:path'
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
  readdirSync,
} from 'node:fs'
import { safe, hash, manifestFile, lockFile, appDir } from './guard.mjs'
import { analyze } from './analyze.mjs'
import { starter } from './starter.mjs'

export function setupPlan(root) {
  const has = (file) => existsSync(safe(root, file))
  if (has(manifestFile) && has('intent.md')) return null
  const name = basename(root)
  const pkg = has('package.json')
    ? JSON.parse(readFileSync(safe(root, 'package.json'), 'utf8'))
    : {}
  const deps = { ...pkg.devDependencies, ...pkg.dependencies }
  const owners = {}
  let framework = 'vanilla',
    issue = ''
  if (has('.intentframe') || has('intent.md') || has('routes'))
    issue =
      '기존 intent.md, routes 또는 .intentframe 폴더와 충돌합니다. 파일을 변경하지 않았습니다.'
  else if (deps.next) {
    framework = 'next'
    const base = has('src/app') ? 'src/app' : 'app'
    function walk(dir, id) {
      for (const entry of readdirSync(safe(root, dir), {
        withFileTypes: true,
      })) {
        const file = dir + '/' + entry.name
        if (
          entry.isDirectory() &&
          /^[\p{L}\p{N}-]+$/u.test(entry.name) &&
          entry.name !== 'resources'
        )
          walk(file, id + '/' + entry.name)
        if (entry.isFile() && /^page\.(jsx?|tsx?)$/.test(entry.name))
          owners[id] = [file]
      }
    }
    if (has(base)) walk(base, 'routes')
    if (!Object.keys(owners).length)
      issue = 'Next.js App Router에서 지원하는 정적 페이지를 찾지 못했습니다.'
  } else if (deps.vite && deps.react) {
    framework = 'react'
    const entry = ['src/App.tsx', 'src/App.jsx', 'src/App.js'].find(has)
    if (entry && has('index.html')) owners.routes = [entry]
    else
      issue =
        'Vite React의 index.html 또는 src/App 진입 파일을 찾지 못했습니다.'
  } else if (has('index.html') && !deps.vite) owners.routes = ['index.html']
  else if (
    ['src', 'app', 'pages', 'public', 'index.js', 'index.ts'].some(has) ||
    pkg.scripts?.dev ||
    pkg.scripts?.start ||
    deps.react ||
    deps.vite
  )
    issue = '지원하는 웹 진입 파일을 찾지 못했습니다. 기존 코드는 유지됩니다.'
  const existing = !!Object.keys(owners).length
  const sources = Object.values(owners).flat()
  if (sources.some((file) => !lstatSync(safe(root, file)).isFile()))
    issue = '일반 파일만 연결할 수 있습니다.'
  const signature = hash(
    JSON.stringify([
      framework,
      owners,
      issue,
      sources.map((f) => lstatSync(safe(root, f)).mtimeMs),
    ]),
  )
  return { name, framework, owners, existing, issue, signature }
}
export function setup(root, signature) {
  const plan = setupPlan(root)
  if (!plan || signature !== plan.signature || plan.issue)
    throw Error('폴더 상태가 변경됐습니다. 다시 확인하세요.')
  const { name, framework, existing, owners } = plan
  const write = (file, text) => {
    const path = safe(root, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text, { flag: 'wx' })
  }
  mkdirSync(safe(root, '.intentframe'))
  writeFileSync(
    join(root, '.intentframe', '.gitignore'),
    'qa/\nrunning*/\nusage.jsonl\nflow.json\napp/dist/\napp/node_modules/\n',
    { flag: 'wx' },
  )
  if (!existing) {
    owners.routes = Object.keys(starter)
    for (const [file, source] of Object.entries(starter))
      write(appDir + '/' + file, source)
  }
  write(
    'intent.md',
    '# ' + name.replace(/[\r\n]/g, ' ') + '\n\nframework = ' + framework + '\n',
  )
  for (const id of Object.keys(owners))
    write(
      id + '/page.md',
      existing
        ? '기존 ' + (id.slice(6) || '/') + ' 페이지의 동작을 유지합니다.\n'
        : '',
    )
  write(
    manifestFile,
    JSON.stringify({ framework, existing, owners }, null, 2) + '\n',
  )
  const report = analyze(root)
  write(lockFile, JSON.stringify(report.lock, null, 2) + '\n')
}
function escape(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
export function welcome(plan, nonce) {
  const { name, framework, existing, owners, issue, signature } = plan
  const sources = Object.values(owners).flat()
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>프로젝트 시작 · IntentFrame Studio</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f7f8fc;color:#17182a;font:15px -apple-system,BlinkMacSystemFont,sans-serif}header{background:white;border-bottom:1px solid #e1e3ee;padding:19px 24px;font-size:19px;font-weight:700;letter-spacing:-.5px}header em{font: bold 21px monospace;color:#443adc}main{max-width:690px;margin:clamp(36px,10vh,120px) auto;padding:0 22px}h1{font-size:30px;letter-spacing:-1px;margin:8px 0}p,small{color:#61657a;line-height:1.65}p{margin:12px 0 24px}article{padding:28px;background:white;border:1px solid #dce0ed;border-radius:16px;overflow-wrap:anywhere}b{color:#453cc8}button{background:#3d37cf;color:white;border:0;border-radius:8px;padding:13px 24px;font:inherit;cursor:pointer}li{margin:8px 0}ul{padding-left:20px;margin-bottom:24px}</style>
 <header><em>[ ]</em> IntentFrame Studio</header><main><article><b>${escape(name)} · ${framework}</b><h1>${issue ? '프로젝트 확인 필요' : existing ? '기존 프로젝트 연결' : '새 프로젝트 시작'}</h1><p>${issue ? escape(issue) : existing ? '기존 소스와 실행 명령은 그대로 둡니다. 아래 파일을 페이지 명세에 연결합니다.' : '첫 페이지의 요구사항을 작성하고 디자인과 기획 자료를 첨부할 수 있습니다.'}</p>
 ${issue ? '' : '<ul>' + sources.map((f) => '<li>' + escape(f) + '</li>').join('') + '</ul><p>새로 만들 파일 · intent.md, routes/ 아래 페이지별 page.md, .intentframe/ 관리 파일</p><button>' + (existing ? '마이그레이션 시작' : '시작하기') + '</button>'}
 <p role="status"></p></article></main>
 <script nonce="${nonce}">const button=document.querySelector('button');if(button)button.onclick=async()=>{button.disabled=true;try{const response=await fetch('/api',{method:'POST',headers:{'X-Studio':'${nonce}'},body:JSON.stringify({action:'setup',signature:'${signature}'})});const result=await response.json();if(!response.ok)throw Error(result.error);location.replace('/?edit')}catch(e){document.querySelector('[role=status]').textContent=e.message;button.disabled=false}}</script></html>`
}
