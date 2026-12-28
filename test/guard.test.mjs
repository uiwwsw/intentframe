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
  const check = () => enforce(root, 'HEAD', 'routes/home', parse)
  appendFileSync(join(root, 'src/style.css'), '\n')
  assert.deepEqual(check(), ['src/style.css'])
  writeFileSync(join(root, 'services/other.md'), '# Other')
  assert.throws(check, /Outside scope/)
  appendFileSync(
    join(root, 'routes/home/page.md'),
    '\n## Owns\n- services/other.md',
  )
  assert.throws(check, /Ownership changed/)
})
test('graph impact, mixed references, default and conflict states', (t) => {
  const root = app(t)
  const report = () => analyze(root, { adapter: 'vanilla' })
  const add = (file, data) => appendFileSync(join(root, file), data)
  add('services/login.md', '## Requirements\nLog in')
  add('components/header.md', '## Dependencies\n- services/login.md')
  add(
    'routes/home/page.md',
    '\n## Dependencies\n- components/header.md\n## Design\n- ./resources/start.png\n- [UI](https://figma.com/file/example)',
  )
  assert.match(report().errors.join(), /Missing design/)
  add('routes/home/resources/start.png', 'example')
  const state = report()
  assert.deepEqual(state.errors, [])
  assert.deepEqual(impact(state, 'services/login'), [
    'services/login',
    'components/header',
    'routes/home',
  ])
  assert.equal(state.nodes[0].resources.length, 2)
  add('services/login.md', '\n## Dependencies\ncomponents/header.md')
  add('routes/home/page.md', '\n## Basic\n- Title: Other')
  assert.match(report().errors.join(), /cycle/)
  assert.match(report().errors.join(), /Conflict title/)
})
test('static preview handles missing and malformed requests, rejects links and unmanaged output', async (t) => {
  const root = app(t)
  const server = await serve(root, 0)
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  symlinkSync(join(root, 'routes'), join(root, 'src/leak'))
  for (const path of [
    '/missing',
    '/%zz',
    '/leak/home/page.md',
    '/%2e%2e%2fproject.md',
  ])
    assert.equal((await fetch(url + path)).status, 404)
  assert.match(await (await fetch(url)).text(), /<title>IntentFrame/)
  assert.throws(() => build(root), /Unsupported/)
  rmSync(join(root, 'src/leak'))
  mkdirSync(join(root, 'dist'))
  assert.throws(() => build(root), /Unmanaged/)
})
test('custom adapter runs verification before the build', (t) => {
  const root = app(t)
  const cmd = (key) => [
    'node',
    '-e',
    "require('node:fs').appendFileSync('order','" + key + "')",
  ]
  const config = {
    adapter: 'custom',
    verify: cmd('check'),
    build: cmd('build'),
  }
  writeFileSync(
    join(root, 'intent.config.ts'),
    'export default ' + JSON.stringify(config),
  )
  const run = (...args) =>
    execFileSync(process.execPath, ['.intentframe/bin/intent.mjs', ...args], {
      cwd: root,
    })
  run('sync', '--accept')
  run('build')
  assert.equal(readFileSync(join(root, 'order'), 'utf8'), 'checkbuild')
})
