import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  readFileSync,
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  appendFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { workflow } from '../src/flow.mjs'
import { state } from '../src/studio.mjs'
import { cliEnv } from '../src/local-cli.mjs'
import { readDocument } from '../src/config.mjs'
import { history } from '../src/history.mjs'

function fixture(t) {
  const tmp = mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'if-cli-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const root = join(tmp, 'project')
  const mock = (name, source) =>
    writeFileSync(join(tmp, name), '#!' + process.execPath + '\n' + source, {
      mode: 0o755,
    })
  const env = {
    ...process.env,
    PATH: tmp,
    INTENTFRAME_CUSTOM_CLI: join(tmp, 'custom'),
    EXAMPLE_SECRET: 'should-never-be-inherited',
  }
  const cli = (...args) =>
    spawnSync(process.execPath, [resolve('bin/intent.mjs'), ...args], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
  const create = (agent = 'codex') =>
    execFileSync(process.execPath, [
      resolve('bin/create.mjs'),
      root,
      '--agent',
      agent,
    ])
  return { root, mock, cli, create, tmp }
}

test('init, migrate, change project CLI, diagnose auth without writing credentials', (t) => {
  const { root, mock, cli } = fixture(t)
  mkdirSync(root)
  writeFileSync(join(root, 'index.html'), '<main>Sample</main>')
  mock(
    'claude',
    'console.log(JSON.stringify({loggedIn:false,email:"never-print-this"}));process.exit(1)',
  )
  mock('codex', 'console.error("Logged in using ChatGPT")')
  const info = cli('doctor', '--json')
  assert.equal(info.status, 0, info.stderr)
  assert.doesNotMatch(info.stdout, /never-print-this/)
  const rows = JSON.parse(info.stdout)
  assert.equal(rows.find((r) => r.id === 'claude').auth, 'login')
  assert.equal(rows.find((r) => r.id === 'codex').auth, 'ready')
  assert.ok(JSON.parse(cli('init', '--json').stdout).drafts.routes)
  const out = cli('migrate', '--accept', '--agent', 'claude')
  assert.equal(out.status, 0, out.stderr)
  assert.equal(JSON.parse(cli('agent', 'codex').stdout).previous, 'claude')
  assert.equal(JSON.parse(cli('status').stdout).agent, 'codex')
  assert.equal(cli('agent', '../foo').status, 1)
  assert.equal(
    readFileSync(join(root, 'index.html'), 'utf8'),
    '<main>Sample</main>',
  )
  assert.match(
    readDocument('agent = other', 'routes/page.md', { agent: 'codex' })
      .errors[0],
    /project only/,
  )
})

test('secrets and injection variables are not inherited', (t) => {
  const { root, tmp } = fixture(t)
  mkdirSync(root)
  const env = cliEnv(root, 'codex', {
    PATH: [root, tmp].join(':'),
    OPENAI_API_KEY: 'a',
    ANTHROPIC_API_KEY: 'b',
    GITHUB_TOKEN: 'c',
    NODE_OPTIONS: 'd',
    CODEX_HOME: 'managed',
  })
  assert.deepEqual(env, { PATH: tmp, CODEX_HOME: 'managed' })
})

test('quota failure persists, switch agent with context and keep applied pages', (t) => {
  const { root, mock, cli, create } = fixture(t)
  create()
  mock(
    'codex',
    'console.error("429 quota exceeded secret-provider-text"); process.exit(1)',
  )
  const before = cli('run', '--json')
  assert.equal(JSON.parse(before.stdout).executed, false)
  const fail = cli('run', '--execute', '--json')
  assert.equal(fail.status, 1, fail.stderr)
  assert.equal(JSON.parse(fail.stdout).phase, 'paused')
  assert.match(fail.stdout, /한도/)
  assert.doesNotMatch(fail.stdout, /secret-provider-text/)
  assert.equal(cli('agent', 'custom').status, 0)
  mock(
    'custom',
    [
      'const input=JSON.parse(require("node:fs").readFileSync(0,"utf8"))',
      'if(input.handoff.previousAgent!=="codex"||process.env.EXAMPLE_SECRET)process.exit(1)',
      'console.log(JSON.stringify({files:input.files}))',
    ].join('\n'),
  )
  const applied = cli('run', 'routes', '--execute')
  assert.equal(applied.status, 0, applied.stderr)
  assert.ok(JSON.parse(applied.stdout).applied)
  assert.equal(cli('agent', 'gemini').status, 0)
  const s = JSON.parse(cli('status').stdout)
  assert.equal(s.pages[0].implemented, true)
  assert.doesNotMatch(
    readFileSync(join(root, '.intentframe/usage.jsonl'), 'utf8'),
    /secret-provider-text/,
  )
  assert.equal(
    history(root, 'routes').some((r) => r.receipt?.failure === 'limit'),
    true,
  )
})

test('separate controllers coordinate pause, prevent concurrent writes and resume only remaining pages', async (t) => {
  const { root, create } = fixture(t)
  create()
  mkdirSync(join(root, 'routes/next'))
  writeFileSync(
    join(root, 'routes/next/page.md'),
    'next\nreference = ../page.md\n',
  )
  const read = () => state(root)
  const second = workflow(root, read)
  const done = []
  const run = async (_, id, revision, feedback, ctrl) => {
    done.push(id)
    assert.equal(second.snapshot().flow.phase, 'running')
    assert.throws(() => second.start(revision))
    second.pause()
    assert.ok(ctrl.paused())
    const page = read().nodes.find((p) => p.id === id)
    appendFileSync(
      join(root, '.intentframe/usage.jsonl'),
      JSON.stringify({
        agent: 'codex',
        id,
        at: new Date().toISOString(),
        applied: true,
        key: page.qa.key,
      }) + '\n',
    )
    return { revision }
  }
  const first = workflow(root, read, run)
  await first.start(read().revision)
  assert.deepEqual(done, ['routes'])
  assert.equal(second.snapshot().flow.phase, 'paused')
  assert.deepEqual(second.snapshot().flow.queue, ['routes/next'])
})

test('review interrupted after implementation resumes without repeating edits', async (t) => {
  const { root, create } = fixture(t)
  create()
  const read = () => state(root)
  const a = workflow(root, read, async (_, id) => {
    const key = read().nodes.find((n) => n.id === id).qa.key
    appendFileSync(
      join(root, '.intentframe/usage.jsonl'),
      JSON.stringify({ id, at: new Date().toISOString(), applied: true, key }) +
        '\n',
    )
    throw Error('review interrupted')
  })
  await a.start(read().revision)
  assert.equal(a.snapshot().flow.phase, 'paused')
  let verifyOnly
  const b = workflow(root, read, async (_, id, revision, feedback, ctrl) => {
    verifyOnly = ctrl.verifyOnly
    return { revision }
  })
  await b.start(read().revision)
  assert.equal(verifyOnly, true)
  assert.deepEqual(b.snapshot().flow.queue, [])
})

test('headless plan and QA notes remain resumable and do not run the agent', (t) => {
  const { create, cli, root } = fixture(t)
  create()
  const page = join(root, 'routes/page.md')
  appendFileSync(page, '\ncapture = false\n')
  const original = readFileSync(page, 'utf8')
  writeFileSync(join(root, 'plan.md'), 'Allow password reset')
  const plan = cli('add', '--plan', './plan.md')
  assert.equal(plan.status, 0, plan.stderr)
  const saved = JSON.parse(plan.stdout)
  assert.equal(saved.executed, false)
  const follow = cli('add', 'Reset by email', '--from', saved.request)
  assert.equal(follow.status, 0, follow.stderr)
  assert.equal(cli('fix', 'Button contrast').status, 0)
  const records = JSON.parse(cli('history', 'routes').stdout)
  assert.equal(records.length, 3)
  assert.equal(records[0].kind, 'QA 수정')
  assert.equal(records[1].origin, saved.request)
  assert.deepEqual(records[1].files, ['plan.md'])
  assert.equal(readFileSync(page, 'utf8'), original)
  assert.equal(cli('add', '--plan', '../plan.md').status, 1)
})

for (const id of ['gemini', 'opencode', 'claude', 'codex']) {
  test(
    id + ' local runner sends stdin, limits tools and records reported usage',
    (t) => {
      const { create, mock, cli } = fixture(t)
      create(id)
      mock(
        id,
        [
          'const fs=require("node:fs"),args=process.argv.slice(2)',
          'if(args[0]==="--version"){console.log("1.2.27");process.exit(0)}',
          'const input=JSON.parse(fs.readFileSync(0,"utf8"))',
          'if(process.env.EXAMPLE_SECRET||input.settings.agent!=="' +
            id +
            '")process.exit(1)',
          'const text=JSON.stringify({files:input.files})',
          'const send=data=>console.log(JSON.stringify(data))',
          'const usage={input_tokens:12,output_tokens:5}',
          'switch(input.settings.agent){',
          'case "codex": if(!args.includes("read-only"))process.exit(2);send({item:{type:"agent_message",text}});send({type:"turn.completed",usage});break',
          'case "claude": if(!args.includes("--strict-mcp-config"))process.exit(3);send({result:text,usage});break',
          'case "gemini": if(!fs.readFileSync(args[args.indexOf("--admin-policy")+1],"utf8").includes("deny"))process.exit(4);send({response:text,stats:{models:{test:{tokens:{prompt:12,candidates:5}}}}});break',
          'case "opencode": if(JSON.parse(process.env.OPENCODE_CONFIG_CONTENT).permission["*"]!=="deny")process.exit(5);send({type:"text",part:{text}});send({type:"step_finish",part:{tokens:{input:12,output:5}}});break',
          '}',
        ].join('\n'),
      )
      const out = cli('run', 'routes', '--execute')
      assert.equal(out.status, 0, out.stderr)
      assert.equal(JSON.parse(out.stdout).tokens, 17)
    },
  )
}

test('changing runner does not approve a dirty requirement or other source changes', (t) => {
  const { root, cli } = fixture(t)
  mkdirSync(root)
  const init = cli('init', '--agent', 'codex', '--brief', 'List bookings')
  assert.equal(init.status, 0, init.stderr)
  assert.equal(JSON.parse(cli('status').stdout).phase, 'ready')
  assert.equal(cli('agent', 'claude').status, 0)
  assert.deepEqual(state(root).drift, [])
  appendFileSync(join(root, 'intent.md'), '\npurpose = New customer flow\n')
  appendFileSync(join(root, 'routes/page.md'), '\nrequirements = Add filters\n')
  assert.equal(cli('agent', 'gemini').status, 0)
  assert.deepEqual(state(root).drift.sort(), ['intent.md', 'routes/page.md'])
})
