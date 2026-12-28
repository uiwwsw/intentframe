import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setupPlan, setup } from '../src/projects.mjs'
import { state } from '../src/studio.mjs'
import { serve } from '../src/server.mjs'

test('import nested HTML as an editable brief and serve the preserved page', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'migration-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'about'))
  writeFileSync(join(root, 'index.html'), '<h1>Home</h1>')
  const source = '<h1>About</h1><input placeholder="Email">'
  writeFileSync(join(root, 'about/index.html'), source)
  writeFileSync(join(root, 'contact.html'), '<button>Contact</button>')
  const plan = setupPlan(root)
  assert.equal(plan.framework, 'vanilla')
  assert.match(plan.drafts['routes/about'], /Email/)
  plan.drafts['routes/about'] +=
    '\n## 요구사항\n- Preserve the previous version\n'
  setup(root, plan.signature, plan.drafts)
  assert.match(
    readFileSync(join(root, 'routes/about/page.md'), 'utf8'),
    /Preserve the previous version/,
  )
  assert.equal(readFileSync(join(root, 'about/index.html'), 'utf8'), source)
  assert.deepEqual(state(root).errors, [])
  assert.equal(setupPlan(root), null)
  const server = await serve(root, 0, undefined, true)
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  assert.equal(await (await fetch(base + '/about')).text(), source)
  assert.match(await (await fetch(base + '/contact')).text(), /Contact/)
  assert.equal((await fetch(base + '/routes/about/page.md')).status, 404)
})
test('conflicting routes directory blocks import without writing setup files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'migration-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'routes'))
  writeFileSync(join(root, 'index.html'), '<h1>Home</h1>')
  const plan = setupPlan(root)
  assert.match(plan.issue, /routes/)
  assert.throws(() => setup(root, plan.signature))
  assert.equal(existsSync(join(root, '.intentframe')), false)
  assert.equal(existsSync(join(root, 'intent.md')), false)
})
