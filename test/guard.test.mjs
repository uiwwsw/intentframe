import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  appendFileSync,
  mkdirSync,
  readFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { serve, build } from '../src/server.mjs'
import { analyze, impact } from '../src/analyze.mjs'
import { enforce } from '../src/guard.mjs'
import { parse } from '../src/spec.mjs'

function app(t) {
  const dir = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'app')
  execFileSync(process.execPath, [resolve('bin/create.mjs'), root])
  return root
}
test('base ownership, untracked edits and escalation', (t) => {
  const root = app(t)
  const git = (...args) => execFileSync('git', args, { cwd: root })
  git('init', '-q')
  git('add', '.')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.org',
    'commit',
    '-qm',
    'Base',
  )
  const check = () => enforce(root, 'HEAD', 'routes', parse)
  appendFileSync(join(root, '.intentframe/app/src/style.css'), '\n')
  assert.deepEqual(check(), ['.intentframe/app/src/style.css'])
  writeFileSync(join(root, 'other.md'), '# Other')
  assert.throws(check, /Outside scope/)
  rmSync(join(root, 'other.md'))
  appendFileSync(join(root, '.intentframe/manifest.json'), ' ')
  assert.throws(check, /Outside scope/)
})
test('graph impact, mixed references, default and conflict states', (t) => {
  const root = app(t)
  const report = () => analyze(root)
  const add = (file, data) => appendFileSync(join(root, file), data)
  mkdirSync(join(root, 'routes/_shared'))
  add('routes/_shared/login.md', '## Requirements\nLog in')
  add('routes/_shared/header.md', '## Dependencies\n- routes/_shared/login.md')
  add(
    'routes/page.md',
    '\n## Dependencies\n- routes/_shared/header.md\n## Design\n- ./start.png\n- [UI](https://figma.com/file/example)',
  )
  assert.match(report().errors.join(), /Missing design/)
  add('routes/start.png', 'example')
  const state = report()
  assert.deepEqual(state.errors, [])
  assert.deepEqual(impact(state, 'routes/_shared/login'), [
    'routes/_shared/login',
    'routes/_shared/header',
    'routes',
  ])
  assert.equal(state.nodes.find((n) => n.id === 'routes').resources.length, 2)
  add('routes/_shared/login.md', '\n## Dependencies\nroutes/_shared/header.md')
  add('routes/page.md', '\n## Basic\n- Title: Other')
  assert.match(report().errors.join(), /cycle/)
  assert.match(report().errors.join(), /Conflict title/)
})
test('robots compares indexing separately from link following', (t) => {
  const root = app(t),
    file = join(root, '.intentframe/app/src/index.html')
  const html = readFileSync(file, 'utf8')
  for (const [directives, blocked] of [
    ['index,follow', false],
    ['INDEX, nofollow', false],
    ['noindex,follow', true],
    ['index,noindex', true],
  ]) {
    writeFileSync(
      file,
      html.replace('content="index"', 'content="' + directives + '"'),
    )
    assert.equal(
      analyze(root).errors.some((e) => e.includes('Conflict robots')),
      blocked,
      directives,
    )
  }
})
test('static preview handles missing and malformed requests, rejects links and unmanaged output', async (t) => {
  const root = app(t)
  const server = await serve(join(root, '.intentframe/app'), 0)
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  symlinkSync(join(root, 'routes'), join(root, '.intentframe/app/src/leak'))
  for (const path of [
    '/missing',
    '/%zz',
    '/leak/home/page.md',
    '/%2e%2e%2fproject.md',
  ])
    assert.equal((await fetch(url + path)).status, 404)
  assert.match(await (await fetch(url)).text(), /<title>IntentFrame/)
  assert.throws(() => build(join(root, '.intentframe/app')), /Unsupported/)
  rmSync(join(root, '.intentframe/app/src/leak'))
  mkdirSync(join(root, '.intentframe/app/dist'))
  assert.throws(() => build(join(root, '.intentframe/app')), /Unmanaged/)
})
test('custom adapter runs verification before the build', (t) => {
  const root = app(t)
  const cmd = (key) => [
    'node',
    '-e',
    "require('node:fs').appendFileSync('order','" + key + "')",
  ]
  writeFileSync(
    join(root, 'intent.md'),
    'framework = custom\nverify = ' +
      JSON.stringify(cmd('check')) +
      '\nbuild = ' +
      JSON.stringify(cmd('build')),
  )
  const run = (...args) =>
    execFileSync(process.execPath, ['.intentframe/bin/intent.mjs', ...args], {
      cwd: root,
    })
  run('sync', '--accept')
  run('build')
  assert.equal(
    readFileSync(join(root, '.intentframe/app/order'), 'utf8'),
    'checkbuild',
  )
})

import { runAgent, usage } from '../src/agent.mjs'
import { progress, saveQA } from '../src/qa.mjs'
test('one-line brief is valid and pending until implementation; settings reach provider', async (t) => {
  const root = app(t)
  for (const file of [
    'src',
    'changes',
    'components',
    'services',
    'policies',
    'assets',
    'intent.config.ts',
    'project.md',
  ])
    assert.throws(() => readFileSync(join(root, file)), /ENOENT/)
  mkdirSync(join(root, 'routes/login'))
  const path = join(root, 'routes/login/page.md')
  writeFileSync(path, '로그인 페이지임.')
  const report = analyze(root)
  assert.deepEqual(report.errors, [])
  assert.equal(report.pending[0].id, 'routes/login')
  assert.equal(
    report.nodes.find((n) => n.id === 'routes/login').fields.path[0],
    '/login',
  )
  const project = join(root, 'intent.md')
  writeFileSync(
    project,
    readFileSync(project, 'utf8').replace('agent = codex', 'agent = claude'),
  )
  appendFileSync(path, '\nreasoning = high\nmodel = example\nbudget = $2\n')
  const output = '.intentframe/app/src/login/index.html'
  let count = 0
  const invoke = (agent, args, opts) => {
    assert.equal(agent, 'claude')
    assert.deepEqual(args.slice(-6), [
      '--model',
      'example',
      '--effort',
      'high',
      '--max-budget-usd',
      '2',
    ])
    assert.equal(JSON.parse(opts.input).files[output], null)
    count++
    return {
      status: 0,
      stdout: JSON.stringify({
        result: JSON.stringify({ files: { [output]: '<main>Login</main>' } }),
        total_cost_usd: 2,
        usage: { input_tokens: 120, output_tokens: 20 },
        modelUsage: { example: {} },
      }),
    }
  }
  const run = () => runAgent(root, 'routes/login', { execute: true, invoke })
  assert.equal((await run()).applied, true)
  assert.equal(usage(root)[0].tokens, 140)
  assert.equal(readFileSync(join(root, output), 'utf8'), '<main>Login</main>')
  await assert.rejects(run, /Budget exhausted/)
  assert.equal(count, 1)
  assert.deepEqual(analyze(root).pending, [])
})
test('agent proposal cannot target another route or project config', async (t) => {
  const root = app(t)
  const invoke = () => ({
    status: 0,
    stdout: JSON.stringify({
      item: {
        type: 'agent_message',
        text: JSON.stringify({ files: { 'intent.md': 'bad' } }),
      },
    }),
  })
  await assert.rejects(
    () => runAgent(root, 'routes', { execute: true, invoke }),
    /out-of-scope/,
  )
  assert.equal(usage(root)[0].applied, false)
  assert.equal(usage(root)[0].tokens, null)
})
test('QA evidence expires when a source file changes', (t) => {
  const root = app(t)
  const read = () => {
    const report = analyze(root)
    return progress(
      root,
      report,
      report.nodes.find((n) => n.id === 'routes'),
    )
  }
  assert.equal(read().percent, 60)
  saveQA(
    root,
    read(),
    {
      capture: { width: 900, height: 600, lifecycle: { pass: true } },
      checked: [0],
    },
    Buffer.from('fixture'),
  )
  assert.equal(read().percent, 100)
  appendFileSync(join(root, '.intentframe/app/src/style.css'), '\n')
  assert.equal(read().percent, 40)
  assert.equal(read().capture, undefined)
})
