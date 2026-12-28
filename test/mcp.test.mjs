import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { setup, setupPlan } from '../src/projects.mjs'
import { mcpConfig } from '../src/mcp.mjs'
import { event } from '../src/history.mjs'

test('MCP stdio scopes read-only access to a managed project and ignores notifications', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mcp project '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(
    join(dir, 'index.html'),
    '<h1>Welcome</h1><input type="hidden" name="secret"><script>const key="secret"</script>',
  )
  const initial = setupPlan(dir)
  assert.doesNotMatch(initial.drafts.routes, /secret/)
  setup(dir, initial.signature)
  const md = join(dir, 'routes/page.md')
  const before = readFileSync(md, 'utf8')
  event(dir, 'routes', {
    type: 'feedback',
    message: 'Change heading',
    baseVersion: 'v1',
    before: 'private-digest',
  })
  const { command, args } = mcpConfig(dir).mcpServers.intentframe
  const input =
    [
      { method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { method: 'notifications/initialized' },
      { method: 'tools/list' },
      ...[
        ['list_pages', {}],
        ['get_requirements', { page: 'routes' }],
        ['get_changes', { page: 'routes' }],
        ['get_requirements', { page: '../other' }],
        ['get_changes', { page: 'routes', root: '/' }],
        ['save', {}],
      ].map(([name, args]) => ({
        method: 'tools/call',
        params: { name, arguments: args },
      })),
    ]
      .map((m, i) =>
        JSON.stringify({ jsonrpc: '2.0', id: i === 1 ? undefined : i, ...m }),
      )
      .join('\n') + '\n'
  const raw = execFileSync(command, args, {
    cwd: tmpdir(),
    input,
    encoding: 'utf8',
  })
  assert.doesNotMatch(raw, /private-digest|secret|<script>/)
  const [init, tools, pages, requirements, changes, unknown, extra, write] = raw
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  assert.equal(init.result.protocolVersion, '2025-06-18')
  assert.equal(tools.result.tools.length, 3)
  assert.ok(tools.result.tools.every((t) => t.annotations.readOnlyHint))
  assert.match(pages.result.content[0].text, /routes/)
  assert.match(requirements.result.content[0].text, /Welcome/)
  assert.match(changes.result.content[0].text, /Change heading/)
  assert.equal(unknown.result.isError, true)
  assert.equal(extra.error.code, -32602)
  assert.equal(write.error.code, -32602)
  assert.equal(readFileSync(md, 'utf8'), before)
})

for (const [framework, dependencies, entry] of [
  ['next', { next: '*' }, 'app/about/page.tsx'],
  ['react', { react: '*', vite: '*' }, 'src/App.jsx'],
]) {
  test(
    framework +
      ' migration never executes user code or imports hidden values and rejects stale drafts',
    async (t) => {
      const { mkdirSync, existsSync } = await import('node:fs')
      const { dirname } = await import('node:path')
      const dir = mkdtempSync(join(tmpdir(), 'migration '))
      t.after(() => rmSync(dir, { recursive: true, force: true }))
      const source = join(dir, entry)
      mkdirSync(dirname(source), { recursive: true })
      const pkg = JSON.stringify({
        dependencies,
        scripts: { dev: 'my dev command' },
      })
      writeFileSync(join(dir, 'package.json'), pkg)
      if (framework === 'react')
        writeFileSync(join(dir, 'index.html'), '<main></main>')
      const code = `throw Error("do not execute")
   function Page(){return <main>
   <h1>Title</h1><a href="/home?key=nope">Welcome</a>
   <button onClick={()=>save()}>Save now</button><input type="hidden" name="nope"/>
   <input placeholder="Email"/><script>const hidden="nope"</script>
   <p>{props.nope}</p></main>}`
      writeFileSync(source, code)
      const id = framework === 'react' ? 'routes' : 'routes/about'
      const plan = setupPlan(dir)
      const draft = plan.drafts[id]
      for (const name of ['Title', 'Welcome', 'Save now', 'Email'])
        assert.ok(draft.includes(name))
      assert.doesNotMatch(draft, /nope/)
      assert.throws(() =>
        setup(dir, plan.signature, { [id]: draft + 'agent = fake' }),
      )
      writeFileSync(source, code + ' ')
      assert.throws(() => setup(dir, plan.signature))
      assert.equal(existsSync(join(dir, '.intentframe')), false)
      const fresh = setupPlan(dir)
      setup(dir, fresh.signature, fresh.drafts)
      assert.equal(readFileSync(source, 'utf8'), code + ' ')
      assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), pkg)
      assert.match(readFileSync(join(dir, id, 'page.md'), 'utf8'), /Save now/)
    },
  )
}
