#!/usr/bin/env node
import { command, localCommands } from '../src/commands.mjs'
import { mcpConfig, serveMcp } from '../src/mcp.mjs'
import { parseArgs } from 'node:util'
import { resolve, delimiter } from 'node:path'
import { storagePlan } from '../src/storage.mjs'
import { deliveryAssets } from '../src/delivery.mjs'
import { targetFor } from '../src/targets.mjs'
import { loadProject } from '../src/config.mjs'
import { runAgent, usage } from '../src/agent.mjs'
import { readFileSync } from 'node:fs'
import { handoff, restore, upgrade } from '../src/handoff.mjs'
import { studio, state, regression } from '../src/studio.mjs'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { analyze, impact } from '../src/analyze.mjs'
import { enforce, safe, appDir, lockFile } from '../src/guard.mjs'

import { existsSync } from 'node:fs'
import { prepareLoading } from '../src/loading.mjs'
import { serve, build } from '../src/server.mjs'

const root = process.cwd()
async function main() {
  const {
    positionals: [raw, target, ...extra],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      install: { type: 'boolean' },
      markdown: { type: 'boolean' },
      unverified: { type: 'boolean' },
      failed: { type: 'boolean' },
      remaining: { type: 'boolean' },
      page: { type: 'string' },
      from: { type: 'string' },
      plan: { type: 'string', multiple: true },
      agent: { type: 'string' },
      brief: { type: 'string' },
      purpose: { type: 'string' },
      database: { type: 'string' },
      infrastructure: { type: 'string' },
      output: { type: 'string' },
      'non-interactive': { type: 'boolean' },
      project: { type: 'string' },
      evidence: { type: 'boolean' },
      execute: { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      accept: { type: 'boolean' },
      scope: { type: 'string' },
      base: { type: 'string' },
      port: { type: 'string' },
    },
  })
  const cmd = raw === 'qa' ? 'test' : raw
  if (v.install && (cmd !== 'doctor' || target !== 'codex'))
    throw Error('intent doctor codex --install 을 사용하세요.')
  if (v.brief !== undefined && cmd !== 'init')
    throw Error('Use --brief with init')
  if (v.help || !cmd)
    return console.log(
      'intent init [--brief <requirement>] [--database auto|sqlite|indexeddb|none] [--infrastructure auto|local|static] | migrate --accept [--agent <cli>] | doctor [cli] [--install] | login codex | agent [cli] | requirements | refine [page] | report [--markdown] | status [--unverified|--failed|--remaining] | verify REQ-id | implement|fix REQ-id[,REQ-id] [--execute] | history REQ-id | run [--execute] | pause | resume [--execute] | fix|add [message] [--page id] [--plan file] [--from key] [--execute] | history [id] | versions [id] | qa [id] | mcp-config | mcp [--project path] | test [id] | handoff <id> [--evidence] | restore <id> --accept | upgrade [--accept] | studio | run <id> [--execute] | usage | dev [--port N] | preview | generate | plan [id] | sync [--accept] | verify | build\nOptions: --json, --base <ref> --scope <id,id>',
    )
  if ((v.page || v.from || v.plan) && !['fix', 'add'].includes(cmd))
    throw Error('Invalid arguments. See intent --help')
  if (
    !['init', 'migrate'].includes(cmd) &&
    (v.agent !== undefined ||
      v.output !== undefined ||
      v.purpose !== undefined ||
      v.database !== undefined ||
      v.infrastructure !== undefined)
  )
    throw Error('설정은 intent init 또는 intent agent 를 사용하세요.')
  if (v.markdown && cmd !== 'report') throw Error('Use --markdown with report')
  if ((v.failed || v.unverified || v.remaining) && cmd !== 'status')
    throw Error('Use filters with status')
  if (
    (cmd === 'verify' && target) ||
    localCommands.includes(cmd) ||
    (cmd === 'run' && !target)
  ) {
    if (
      extra.length ||
      (v.execute &&
        !['run', 'resume', 'fix', 'add', 'implement'].includes(cmd)) ||
      (v.accept && !['init', 'migrate'].includes(cmd))
    )
      throw Error('Invalid arguments. See intent --help')
    if (v.scope !== undefined || v.base !== undefined)
      enforce(root, v.base, v.scope)
    return command(root, cmd, target, v)
  }
  if (
    ![
      'mcp',
      'mcp-config',
      'test',
      'handoff',
      'restore',
      'upgrade',
      'studio',
      'run',
      'usage',
      'dev',
      'preview',
      'generate',
      'plan',
      'sync',
      'verify',
      'build',
    ].includes(cmd) ||
    extra.length ||
    (target && !['plan', 'run', 'test', 'handoff', 'restore'].includes(cmd)) ||
    (v.execute && cmd !== 'run') ||
    (v.accept && !['sync', 'upgrade', 'restore'].includes(cmd))
  )
    throw Error('Invalid arguments. See intent --help')
  if (cmd === 'mcp') return serveMcp(resolve(v.project || root), state)
  if (cmd === 'mcp-config')
    return console.log(JSON.stringify(mcpConfig(root), null, 2))
  if (v.scope !== undefined || v.base !== undefined)
    enforce(root, v.base, v.scope)
  if (cmd === 'upgrade')
    return console.log(JSON.stringify(upgrade(root, !!v.accept)))
  if (['handoff', 'restore', 'test'].includes(cmd)) {
    const current = state(root)
    const pages = current.nodes.filter(
      (n) => n.qa && (!target || n.id === target),
    )
    if (!pages.length || (!target && cmd !== 'test'))
      throw Error('페이지 ID를 확인하세요.')
    if (cmd === 'handoff')
      return console.log(
        JSON.stringify(handoff(root, pages[0], v.evidence), null, 2),
      )
    if (cmd === 'restore') {
      if (!v.accept) throw Error('restore requires --accept')
      return console.log(restore(root, pages[0], readFileSync(0)))
    }
    const results = []
    for (const page of pages)
      results.push(await regression(root, current, page))
    if (results.some((r) => !r.pass)) process.exitCode = 1
    return console.log(JSON.stringify(results, null, 2))
  }
  const setup =
    !existsSync(safe(root, 'intent.md')) &&
    ['studio', 'dev', 'generate'].includes(cmd)
  const config = setup ? { settings: {} } : loadProject(root)
  let app = safe(root, appDir)
  if (['studio', 'dev', 'generate'].includes(cmd)) {
    const server = await studio(
      root,
      Number(v.port ?? config.settings.studioPort ?? 3100),
      cmd === 'generate',
    )
    console.log('http://127.0.0.1:' + server.address().port)
    return
  }
  if (cmd === 'usage') return console.log(JSON.stringify(usage(root), null, 2))
  if (cmd === 'run') {
    const result = await runAgent(root, target, { execute: v.execute })
    console.log(JSON.stringify(result, null, 2))
    if (result.issues?.length) process.exitCode = 1
    return
  }
  const vanilla = config.adapter === 'vanilla'
  if (!['vanilla', 'react', 'next', 'custom'].includes(config.adapter))
    throw Error('Unknown adapter')
  function run(key, extra = []) {
    const args = config[key]
    if (
      !Array.isArray(args) ||
      !args.length ||
      !args.every((a) => typeof a === 'string')
    )
      throw Error('Configure ' + key + ' as a command array')
    const proc = spawnSync(args[0], [...args.slice(1), ...extra], {
      cwd: app,
      stdio: v.json ? ['inherit', 2, 2] : 'inherit',
      env: {
        ...process.env,
        PATH: resolve('node_modules/.bin') + delimiter + process.env.PATH,
      },
    })
    if (proc.error) throw proc.error
    if (proc.status !== 0) throw Error(key + ' failed')
  }
  const report = analyze(root, config)
  if (report.existing) app = root
  if (cmd === 'preview') {
    const source = report.existing ? undefined : prepareLoading(root, report)
    if (report.errors.length) throw Error(report.errors.join('\n'))
    const port = Number(v.port ?? config.port ?? 3000)
    if (!Number.isInteger(port) || port < 0 || port > 65535)
      throw Error('Invalid port')
    if (!vanilla)
      return run(
        'dev',
        v.port || config.port !== undefined ? ['--port', String(port)] : [],
      )
    const server = await serve(
      app,
      port,
      source,
      report.existing,
      deliveryAssets(report),
      storagePlan(report.settings, report.existing).database === 'sqlite'
        ? { root }
        : undefined,
    )
    console.log('http://127.0.0.1:' + server.address().port)
    return
  }

  if (cmd === 'build' && targetFor(config.settings.output).prototype)
    throw Error(
      '이 목표는 웹 시제품 미리보기만 지원합니다. 네이티브 패키지를 만들 수 없습니다.',
    )
  const affected = impact(report, target)
  if (!report.errors.length && !report.pending.length && v.accept) {
    writeFileSync(
      safe(root, lockFile),
      JSON.stringify(report.lock, null, 2) + '\n',
    )
    report.drift = []
  }
  const { nodes, errors, drift } = report
  const ok = !errors.length && !drift.length && !report.pending.length
  if (ok && ['verify', 'build'].includes(cmd)) {
    if (report.existing) {
      if (cmd === 'build')
        throw Error('Use the original project build command.')
      return console.log('verify OK')
    }
    const source = prepareLoading(root, report, cmd === 'build')
    if (!vanilla || config.verify) run('verify')
    if (cmd === 'build')
      vanilla ? build(app, source, deliveryAssets(report)) : run('build')
  }
  if (v.json)
    console.log(
      JSON.stringify(
        {
          adapter: config.adapter,
          settings: report.settings,
          pending: report.pending,
          affected,
          nodes,
          errors,
          drift,
          ok,
        },
        null,
        2,
      ),
    )
  else {
    if (cmd === 'plan')
      console.log(
        '목표 · ' +
          targetFor(config.settings.output).label +
          ' · ' +
          (config.settings.purpose || '목적 미지정') +
          ' · ' +
          targetFor(config.settings.output).hint,
      )
    if (cmd === 'plan')
      for (const n of nodes)
        console.log(
          n.id +
            ' -> ' +
            (n.dependencies.join(', ') || '—') +
            ' | ' +
            (n.fields.owns ?? []).join(', '),
        )
    for (const item of report.pending) console.log('Pending: ' + item.file)
    if (affected.length) console.log('Affected: ' + affected.join(', '))
    for (const msg of errors) console.error(msg)
    for (const file of drift) console.log('Drift: ' + file)
    if (ok) console.log(cmd + ' OK')
  }
  if (errors.length || (!ok && cmd !== 'plan')) process.exitCode = 1
}
main().catch((e) => {
  console.error(
    process.argv.includes('--json')
      ? JSON.stringify({ error: e.message })
      : e.message,
  )
  process.exitCode = 1
})
