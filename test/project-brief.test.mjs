import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  loadProject,
  projectInputs,
  projectSection,
  projectTemplate,
  readDocument,
  setGoal,
  setAgent,
} from '../src/config.mjs'
import { setup, setupPlan } from '../src/projects.mjs'
import { runAgent } from '../src/agent.mjs'

function folder(t) {
  const root = mkdtempSync(join(tmpdir(), 'project-brief-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}
const description = [
  '## 프로젝트 설명',
  '동네 중고 거래',
  '## 기술 스택',
  'SQLite',
  'agent = claude',
  'purpose = 예시',
  'requirements = 예시',
  '## 정책',
  '~~~md',
  '## IntentFrame',
  'dev = ["example"]',
  '~~~',
  '목록은 20개씩',
].join('\r\n')

test('keep a file-first description intact and out of runtime settings and the feature tree', async (t) => {
  const root = folder(t)
  const file = join(root, 'intent.md')
  writeFileSync(file, description)
  const plan = setupPlan(root)
  assert.equal(plan.issue, '')
  setup(root, plan.signature, undefined, {
    agent: 'codex',
    purpose: '거래',
    brief: '상품 등록',
  })
  const source = readFileSync(file, 'utf8')
  assert.ok(source.startsWith(description + '\r\n\r\n## IntentFrame\r\n'))
  const config = loadProject(root)
  assert.deepEqual(config.errors, [])
  assert.equal(config.settings.agent, 'codex')
  assert.equal(config.settings.purpose, '거래')
  assert.equal(config.fields.requirements, undefined)
  assert.equal(
    readFileSync(join(root, 'routes/page.md'), 'utf8'),
    'requirements = 상품 등록\n',
  )
  const updated = setGoal(source, {
    output: 'mobile-web',
    purpose: '거래와 채팅',
    agent: 'gemini',
  })
  assert.ok(updated.startsWith(description))
  assert.equal(readDocument(updated, 'intent.md').settings.agent, 'gemini')
  assert.equal(projectInputs(source), projectInputs(setAgent(source, 'claude')))
  assert.notEqual(
    projectInputs(source),
    projectInputs(source.replace('agent = claude', 'agent = gemini')),
  )
  const prompts = []
  for (const task of [
    { role: 'plan', purpose: 'outline', instruction: 'Plan features' },
    undefined,
  ]) {
    const result = await runAgent(root, 'routes', {
      execute: true,
      task,
      invoke: async (id, args, opts) => {
        prompts.push(JSON.parse(opts.input))
        return {
          status: 0,
          stdout: JSON.stringify({
            item: {
              type: 'agent_message',
              text: JSON.stringify({ question: 'stop' }),
            },
          }),
        }
      },
    })
    assert.equal(result.question, 'stop')
  }
  assert.deepEqual(
    prompts.map((p) => p.role),
    ['plan', 'implement'],
  )
  for (const p of prompts) {
    assert.equal(p.project, source)
    assert.equal(p.settings.agent, 'codex')
    assert.doesNotMatch(p.page, /SQLite/)
  }
})
test('file-first migration detects stale content before writing any files', (t) => {
  const root = folder(t)
  const file = join(root, 'intent.md')
  const html = join(root, 'index.html')
  writeFileSync(html, '<h1>Shop</h1>')
  writeFileSync(file, description)
  const plan = setupPlan(root)
  assert.match(plan.drafts.routes, /Shop/)
  writeFileSync(file, description + ' 변경')
  assert.throws(() => setup(root, plan.signature), /변경/)
  assert.equal(existsSync(join(root, '.intentframe')), false)
  const fresh = setupPlan(root)
  setup(root, fresh.signature)
  assert.ok(readFileSync(file, 'utf8').startsWith(description + ' 변경'))
  assert.equal(readFileSync(html, 'utf8'), '<h1>Shop</h1>')
  assert.match(readFileSync(join(root, 'routes/page.md'), 'utf8'), /Shop/)
})
test('preserve unrelated files and existing settings without a manifest', (t) => {
  const root = folder(t)
  for (const original of [
    'unrelated text',
    'framework = react',
    '## 프로젝트 설명\n## IntentFrame\nagent = custom',
    '## 프로젝트 설명\n~~~\nexample',
  ]) {
    writeFileSync(join(root, 'intent.md'), original)
    const plan = setupPlan(root)
    assert.ok(plan.issue)
    assert.throws(() => setup(root, plan.signature))
    assert.equal(readFileSync(join(root, 'intent.md'), 'utf8'), original)
    assert.equal(existsSync(join(root, '.intentframe')), false)
  }
})
test('legacy projects, code samples, diagnostics and per-page overrides stay independent', () => {
  const legacy = '# App\n~~~\n## 프로젝트 설명\n~~~\nagent = gemini\n'
  assert.equal(projectSection(legacy), null)
  assert.equal(readDocument(legacy, 'intent.md').settings.agent, 'gemini')
  assert.equal(setAgent(legacy, 'codex'), legacy.replace('gemini', 'codex'))
  const source = projectTemplate('Demo', 'output = bad\n')
  assert.match(readDocument(source, 'intent.md').errors[0], /intent.md:7 output/)
  const page = readDocument(
    '## 프로젝트 설명\nagent = claude\nretry = 3',
    'routes/page.md',
    { agent: 'codex' },
  )
  assert.equal(page.settings.agent, 'codex')
  assert.match(page.errors[0], /agent project only/)
  assert.equal(page.settings.retry, 3)
  assert.ok(
    setAgent(description, 'gemini').includes(
      '## IntentFrame\r\nagent = gemini',
    ),
  )
})
