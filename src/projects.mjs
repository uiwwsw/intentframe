import { installed } from './local-cli.mjs'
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
import { projectTemplate, projectSection, setGoal } from './config.mjs'
import { targets } from './targets.mjs'
import { draftPage } from './reverse.mjs'
import { document } from './spec.mjs'
import { analyze } from './analyze.mjs'
import { starter } from './starter.mjs'

// Only adopt a file explicitly started as a project description. Existing
// configuration files without a matching manifest still need manual recovery.
function readDescription(root) {
  const file = safe(root, 'intent.md')
  if (!existsSync(file)) return ''
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024) return null
  const raw = readFileSync(file, 'utf8')
  const section = projectSection(raw)
  if (
    section?.start !== 0 ||
    section.end !== -1 ||
    raw.match(/^## 프로젝트 설명[ \t]*\r?$/gm)?.length !== 1 ||
    raw.includes('\uFFFD') ||
    raw.includes('\0') ||
    projectSection(raw + '\n## IntentFrame').end < 0
  )
    return null
  return raw
}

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
  const description = readDescription(root)
  if (has('.intentframe') || description === null || has('routes'))
    issue =
      description === null
        ? '기존 intent.md를 보호하기 위해 중단했습니다. 새 설명 파일은 첫 줄에 ## 프로젝트 설명을 적고, ## IntentFrame 설정은 초기화 후 추가하세요.'
        : '기존 routes 또는 .intentframe 폴더와 충돌합니다. 파일을 변경하지 않았습니다.'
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
  } else if (has('index.html') && !deps.vite) {
    const skip = new Set([
      'dist',
      'node_modules',
      'build',
      'resources',
      'coverage',
      'vendor',
      'public',
      'out',
      'routes',
    ])
    function walk(dir = '', level = 0) {
      for (const entry of readdirSync(dir ? safe(root, dir) : root, {
        withFileTypes: true,
      })) {
        const name = entry.name
        if (
          entry.isDirectory() &&
          level < 6 &&
          !skip.has(name) &&
          /^[\p{L}\p{N}-]+$/u.test(name)
        )
          walk(dir ? dir + '/' + name : name, level + 1)
        if (!entry.isFile() || !/^[\p{L}\p{N}-]+\.html$/u.test(name)) continue
        const file = dir ? dir + '/' + name : name
        const id =
          'routes' +
          ('/' + file).replace(/\/index\.html$/, '').replace(/\.html$/, '')
        if (owners[id])
          issue = '같은 경로의 HTML 파일이 여러 개 있습니다. ' + id
        owners[id] = [file]
      }
    }
    walk()
  } else if (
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
  let drafts
  const digests = []
  if (existing && !issue) {
    drafts = {}
    let bytes = 0
    for (const [id, [file]] of Object.entries(owners)) {
      const path = safe(root, file)
      const size = lstatSync(path).size
      if (
        size > 1024 * 1024 ||
        (bytes += size) > 16 * 1024 * 1024 ||
        sources.length > 300
      ) {
        issue =
          '페이지가 너무 크거나 많습니다. 페이지당 1MB, 전체 16MB와 300개까지 가져올 수 있습니다.'
        break
      }
      const source = readFileSync(path, 'utf8')
      digests.push(hash(source))
      drafts[id] = draftPage(id, file, source)
    }
  }
  const signature = hash(
    JSON.stringify([
      framework,
      owners,
      issue,
      digests,
      hash(description ?? ''),
    ]),
  )
  return {
    name,
    framework,
    owners,
    existing,
    issue,
    signature,
    drafts,
    description,
  }
}
export function setup(root, signature, edits, goal) {
  const plan = setupPlan(root)
  if (!plan || signature !== plan.signature || plan.issue)
    throw Error('폴더 상태가 변경됐습니다. 다시 확인하세요.')
  const { name, framework, existing, owners } = plan
  const brief = goal?.brief
  if (
    brief !== undefined &&
    (existing ||
      typeof brief !== 'string' ||
      !brief.trim() ||
      brief.length > 4000 ||
      /[\x00-\x1f]/.test(brief))
  )
    throw Error('새 프로젝트의 첫 요구사항은 한 줄, 4000자 이내로 작성하세요.')
  const { description } = plan
  const nl = description.includes('\r\n') ? '\r\n' : '\n'
  const settings = 'framework = ' + framework + nl
  const initial = description
    ? description +
      (description.endsWith('\n') ? '' : nl) +
      nl +
      '## IntentFrame' +
      nl +
      nl +
      settings
    : projectTemplate(name.replace(/[\r\n]/g, ' '), settings)
  const intent = setGoal(initial, goal)
  const drafts = edits ?? plan.drafts
  if (existing) {
    if (!drafts || Object.keys(drafts).length !== Object.keys(owners).length)
      throw Error('모든 페이지 초안을 확인하세요.')
    for (const id of Object.keys(owners)) {
      const value = drafts[id]
      if (typeof value !== 'string' || Buffer.byteLength(value) > 65536)
        throw Error(id + ' 초안을 확인하세요.')
      const { fields, entries } = document(value)
      if (
        !fields.requirements?.length ||
        entries.length ||
        Object.keys(fields).some(
          (k) =>
            !['heading', 'requirements', 'acceptance', 'references'].includes(
              k,
            ),
        )
      )
        throw Error(
          id +
            ' 초안에는 제목, 요구사항, 완료 조건, 참고 자료를 작성하세요. 설정은 가져온 후 변경할 수 있습니다.',
        )
    }
  }
  const write = (file, text) => {
    const path = safe(root, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text, { flag: 'wx' })
  }
  mkdirSync(safe(root, '.intentframe'))
  writeFileSync(
    join(root, '.intentframe', '.gitignore'),
    'data/\nqa/history/\nqa/*.json*\nqa/*.png*\nqa/*.lock\nqa/*.tmp\nrunning*/\nusage.jsonl\nflow.json\napp/dist/\napp/node_modules/\n',
    { flag: 'wx' },
  )
  if (!existing) {
    owners.routes = Object.keys(starter)
    for (const [file, source] of Object.entries(starter))
      write(appDir + '/' + file, source)
  }
  if (description) {
    if (
      readDescription(root) !== description ||
      !intent.startsWith(description)
    )
      throw Error('intent.md가 변경됐습니다. 파일을 다시 확인하세요.')
    writeFileSync(safe(root, 'intent.md'), intent.slice(description.length), {
      flag: 'a',
    })
  } else write('intent.md', intent)
  for (const id of Object.keys(owners))
    write(
      id + '/page.md',
      existing
        ? drafts[id].trim() + '\n'
        : brief
          ? 'requirements = ' + brief.trim() + '\n'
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
export function goalFields(root = process.cwd(), existing = false) {
  const options = installed(root)
    .map(
      (r) =>
        '<option value="' +
        r.id +
        '" data-login="' +
        (r.login || '') +
        '" data-installed="' +
        r.installed +
        '">' +
        r.name +
        ' · ' +
        (r.installed ? '설치됨' : '미설치') +
        '</option>',
    )
    .join('')
  return (
    '<div id="goal"><label for="projectAgent">프로젝트 AI CLI</label><select id="projectAgent" aria-describedby="agentHint">' +
    options +
    '</select><small id="agentHint">이 컴퓨터의 CLI 로그인을 사용합니다. API 키를 입력할 필요가 없습니다.</small><button type="button" id="checkAgent">CLI 연결 확인</button><button type="button" id="installCodex" hidden>Codex 설치</button><label for="output">최종 결과물</label><select id="output" aria-describedby="outputHint">' +
    Object.entries(targets)
      .map(
        ([value, t]) =>
          '<option value="' +
          value +
          '" ' +
          (t.prototype ? 'data-prototype="1" ' : '') +
          'data-hint="' +
          escape(t.hint).replaceAll('"', '&quot;') +
          '">' +
          escape(t.label) +
          (t.prototype ? ' · 웹 시제품까지' : '') +
          '</option>',
      )
      .join('') +
    '</select><small id="outputHint">' +
    escape(targets.web.hint) +
    '</small><label for="purpose">서비스 목적 <small>선택</small></label><input id="purpose" maxlength="240" placeholder="예) 관객이 공연을 찾고 좌석을 예매할 수 있게 해요">' +
    '<label for="historyLimit">기록 용량 알림</label><select id="historyLimit" aria-describedby="historyUsage"><option value="100">100 MB</option><option value="500">500 MB</option><option value="1024" selected>1 GB</option><option value="5120">5 GB</option><option value="0">알림 끄기</option></select><small id="historyUsage">모든 버전과 테스트 기록을 보관합니다. 기준을 넘으면 정리를 안내합니다.</small>' +
    '<details id="platform"' +
    (existing ? ' hidden' : '') +
    '><summary>DB와 실행 환경 · 자동 설정</summary><label for="infrastructure">실행 환경</label><select id="infrastructure"><option value="auto">자동</option><option value="local">로컬 개발 서버</option><option value="static">정적 사이트</option></select><label for="database">데이터베이스</label><select id="database"><option value="auto">자동</option><option value="sqlite">SQLite · 로컬 파일</option><option value="indexeddb">IndexedDB · 브라우저</option><option value="none">저장소 사용 안 함</option></select><small id="platformHint">기본 웹 프로젝트는 로컬 서버와 SQLite로 시작합니다. 정적 사이트와 React, Next.js는 브라우저에 저장합니다.</small></details></div>'
  )
}
export const goalStyle =
  '#platform{padding:8px 12px;margin:6px 0;border:1px solid #cedbd5;border-radius:10px}#platform summary{padding:6px 0;cursor:pointer;font-weight:600;font-size:14px}#platform label,#platform small{display:block;margin:10px 0 5px}#goal{display:grid;gap:8px;margin:0 0 20px;min-width:0}#goal select,#goal input{width:100%;min-width:0;padding:10px 12px;border:1px solid #cedbd5;border-radius:8px;background:#fff;color:#152e2a;font:inherit}#goal select:hover,#goal input:hover{border-color:#7ab8ac}#goal select:focus-visible,#goal input:focus-visible{outline:2px solid #7ab8ac;outline-offset:2px;border-color:#006b55}#goal #checkAgent{justify-self:start;margin:0 0 8px;padding:7px 11px;background:#f4f7f5;color:#006b55;border:1px solid #e2f3ec;font:inherit;font-size:13px;border-radius:7px;cursor:pointer}#goal #checkAgent:hover{background:#e8f4ef}#goal #checkAgent:focus-visible{outline:2px solid #7ab8ac;outline-offset:2px}#goal label{font-weight:650}#goal small{color:#536862;line-height:1.55;font-weight:400}#outputHint{margin-bottom:6px;overflow-wrap:anywhere}#installCodex{padding:7px 11px;background:#f4f7f5;color:#006b55;border:1px solid #e2f3ec;font:inherit;font-size:13px;border-radius:7px;cursor:pointer}#installCodex:hover{background:#e8f4ef}#installCodex:focus-visible{outline:2px solid #7ab8ac;outline-offset:2px}'
export function welcome(plan, nonce, root) {
  const { name, framework, existing, owners, issue, signature, drafts } = plan
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>프로젝트 시작 · IntentFrame Studio</title><style>
 *{box-sizing:border-box}body{margin:0;word-break:keep-all;background:#f4f7f5;color:#152e2a;font:15px -apple-system,BlinkMacSystemFont,sans-serif}header{background:#142e29;border-bottom:1px solid #2a4a42;padding:16px 24px;font-size:19px;font-weight:700;letter-spacing:-.5px;color:white}header em{font: bold 21px monospace;color:#7ab8ac}main{max-width:690px;margin:clamp(36px,10vh,120px) auto;padding:0 22px}h1{font-size:30px;letter-spacing:-1px;margin:8px 0}p,small{color:#536862;line-height:1.65}p{margin:12px 0 24px}article{padding:28px;background:white;border:1px solid #cedbd5;border-radius:16px;overflow-wrap:anywhere;box-shadow:0 2px 8px #152e2a0a}b{color:#006b55}button{background:#006b55;color:white;border:0;border-radius:8px;padding:13px 24px;font:inherit;cursor:pointer}button:hover{background:#005a46}button:focus-visible{outline:2px solid #7ab8ac;outline-offset:2px}li{margin:8px 0}ul{padding-left:20px;margin-bottom:24px}textarea{width:100%;height:200px;margin:10px 0;padding:10px;border:1px solid #cedbd5;border-radius:8px;font:inherit}details{margin:16px 0;padding:10px;background:#f4f7f5;border:1px solid #cedbd5;border-radius:8px}summary{cursor:pointer;font-weight:600}#startOptions{background:#fff;padding:14px;margin:20px 0;border:1px solid #e8eceb;border-radius:12px}#startOptions #goal{margin:18px 0 0}#startAgent{font-weight:400;margin-left:6px}#startProject{width:100%;font-weight:600}code{font-size:14px;color:#006b55}p[role=status]:empty{display:none}@media(max-width:500px){main{padding:0 14px;margin:30px auto}article{padding:22px}h1{font-size:25px}header{padding:14px 16px}}${goalStyle}</style>
 <header><em><svg width="21" height="21" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="1" y="1" width="18" height="18" rx="3" stroke="#7ab8ac" stroke-width="2"/><path d="M5 10L9 14L15 6" stroke="#7ab8ac" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></em> IntentFrame Studio</header><main><article><b>${escape(name)} · ${framework}</b><h1>${issue ? '프로젝트 확인 필요' : existing ? '기존 코드에서 요구사항 가져오기' : '새 프로젝트 시작'}</h1><p>${issue ? escape(issue) : existing ? '로컬에서 찾은 화면 요소로 Markdown 초안을 만들었습니다. 내용을 검토한 뒤 가져오세요. 기존 소스와 실행 명령은 그대로 유지됩니다.' : '기능은 스튜디오에서 요청하세요. 기술 스택과 공통 규칙은 <code>intent.md</code>에 자유롭게 적을 수 있습니다.'}</p>
 ${
   issue
     ? ''
     : (plan.description
         ? '<p>작성한 <code>intent.md</code>는 그대로 두고 파일 끝에 실행 설정을 추가합니다.</p>'
         : '') +
       '<details id="startOptions"><summary>세부 설정 <small id="startAgent"></small></summary>' +
       goalFields(root, existing) +
       '</details>' +
       (drafts
         ? Object.entries(drafts)
             .map(
               ([id, content], i) => `
   <details ${i === 0 ? 'open' : ''}>
     <summary>${escape(owners[id][0])} → ${escape(id)}/page.md</summary>
     <p>범위와 비즈니스 규칙을 확인해 주세요.</p>
     <textarea aria-label="${escape(id)} 초안" name="${escape(id)}">${escape(content)}</textarea>
   </details>
 `,
             )
             .join('')
         : '') +
       '<button id="startProject">' +
       (drafts
         ? 'Markdown으로 가져오기'
         : existing
           ? '마이그레이션 시작'
           : '시작하기') +
       '</button>'
 }
 <p role="status"></p></article></main>
 <script nonce="${nonce}">const output=document.getElementById('output');if(output)output.onchange=()=>document.getElementById('outputHint').textContent=output.selectedOptions[0].dataset.hint;const button=document.getElementById('startProject');if(button)(${setupDoctor.toString()})('${nonce}');if(button)(${cliButtons.toString()})('${nonce}');if(button)button.onclick=async()=>{button.disabled=true;try{const data={action:'setup',limitMB:Number(document.getElementById('historyLimit').value),goal:{agent:document.getElementById('projectAgent').value,output:output.value,purpose:document.getElementById('purpose').value,database:document.getElementById('database').value,infrastructure:document.getElementById('infrastructure').value},signature:'${signature}'};if(${!!drafts}){data.drafts={};document.querySelectorAll('textarea').forEach(t=>data.drafts[t.name]=t.value)}const response=await fetch('/api',{method:'POST',headers:{'X-Studio':'${nonce}'},body:JSON.stringify(data)});const result=await response.json();if(!response.ok)throw Error(result.error);location.replace('/?edit')}catch(e){document.querySelector('[role=status]').textContent=e.message;button.disabled=false}}</script></html>`
}

function setupDoctor(token) {
  document.addEventListener('cli-result', ({ detail }) => {
    const ready =
      detail.usable &&
      detail.auth !== 'login' &&
      (detail.id !== 'codex' || detail.auth === 'ready')
    document.getElementById('startAgent').textContent =
      detail.name + (ready ? '' : ' · ' + detail.label)
  })
  const host = document.getElementById('infrastructure')
  const db = document.getElementById('database')
  host.onchange = db.onchange = () => {
    const local = host.value !== 'static'
    db.querySelector('[value=sqlite]').disabled = !local
    if (!local && db.value === 'sqlite') db.value = 'auto'
    const driver =
      db.value === 'auto' ? (local ? 'sqlite' : 'indexeddb') : db.value
    document.getElementById('platformHint').textContent = {
      sqlite:
        '로컬 서버가 SQLite 파일을 관리합니다. 별도 설치가 필요 없습니다.',
      indexeddb: '접속 주소와 브라우저별로 데이터를 저장합니다.',
      none: '앱에 기본 저장소를 추가하지 않습니다.',
    }[driver]
  }
  const agent = document.getElementById('projectAgent'),
    hint = document.getElementById('agentHint')
  agent.onchange = () =>
    (hint.textContent =
      agent.value === 'custom'
        ? 'INTENTFRAME_CUSTOM_CLI에 신뢰할 수 있는 실행 파일의 절대 경로를 지정하세요.'
        : '로컬 CLI에서 로그인하세요. API 키를 입력할 필요가 없습니다.')
  agent.onchange()
}

export function cliButtons(token) {
  const agent = document.getElementById('projectAgent'),
    check = document.getElementById('checkAgent'),
    install = document.getElementById('installCodex'),
    hint = document.getElementById('agentHint')
  let generation = 0,
    installing = false

  const sync = () => {
    install.hidden =
      agent.value !== 'codex' ||
      agent.selectedOptions[0]?.dataset.installed === 'true'
  }

  function showHint(r) {
    if (r.id !== agent.value) return
    const opt = agent.selectedOptions[0]
    opt.dataset.installed = String(r.installed)
    opt.textContent = r.name + ' · ' + (r.installed ? '설치됨' : '미설치')
    install.hidden = !r.canInstall
    hint.textContent = [
      r.name,
      r.label,
      r.canInstall
        ? '아래에서 설치할 수 있습니다.'
        : r.usable && r.auth !== 'ready' && r.login
          ? '터미널에서 ' + r.login + ' 실행 후 다시 확인하세요.'
          : '',
    ]
      .filter(Boolean)
      .join(' · ')
    document.dispatchEvent(new CustomEvent('cli-result', { detail: r }))
  }
  async function diagnose(setup = false) {
    if (installing || !agent.value) return
    if (
      setup &&
      !confirm(
        '공식 npm 패키지 @openai/codex를 사용자 폴더에 설치할까요? 프로젝트 파일은 변경하지 않습니다.',
      )
    )
      return
    const seq = ++generation
    installing = setup
    check.disabled = true
    install.disabled = agent.disabled = setup
    hint.textContent = setup
      ? '사용자 폴더에 Codex 설치 중…'
      : 'CLI 실행과 로그인 확인 중…'

    try {
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'X-Studio': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: setup ? 'installCodex' : 'doctor',
          execute: setup,
          agent: agent.value,
        }),
      })
      const result = await res.json()
      if (!res.ok)
        throw Error(
          result.error ||
            'CLI 상태를 확인하지 못했습니다. 네트워크 오류일 수 있습니다.',
        )
      const [r] = result
      if (seq === generation) showHint(r)
    } catch (e) {
      if (seq === generation) hint.textContent = e.message
    } finally {
      if (seq === generation) {
        installing = false
        check.disabled = agent.disabled = install.disabled = false
      }
    }
  }

  // 초기 진입 시 자동 진단
  queueMicrotask(() => diagnose(false))

  // agent 변경 시 자동 진단
  agent.addEventListener('change', () => {
    queueMicrotask(sync)
    queueMicrotask(() => diagnose(false))
  })

  // 사용자가 확인(체크) 버튼 누르면 재진단
  check.onclick = () => diagnose(false)

  // 설치 버튼 클릭 시 설치 진행
  install.onclick = () => diagnose(true)

  // 외부에서 check-cli 이벤트로 재진단 요청 가능하게
  document.addEventListener('check-cli', () => {
    diagnose(false)
  })
}
