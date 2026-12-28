#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { resolve, delimiter } from 'node:path'
import { loadProject } from '../src/config.mjs'
import { runAgent, usage } from '../src/agent.mjs'
import { studio } from '../src/studio.mjs'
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
    positionals: [cmd, target, ...extra],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      execute: { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      accept: { type: 'boolean' },
      scope: { type: 'string' },
      base: { type: 'string' },
      port: { type: 'string' },
    },
  })
  if (v.help || !cmd)
    return console.log(
      'intent studio | run <id> [--execute] | usage | dev [--port N] | preview | generate | plan [id] | sync [--accept] | verify | build\nOptions: --json, --base <ref> --scope <id,id>',
    )
  if (
    ![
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
    (target && !['plan', 'run'].includes(cmd)) ||
    (v.execute && cmd !== 'run') ||
    (v.accept && cmd !== 'sync')
  )
    throw Error('Invalid arguments. See intent --help')
  if (v.scope !== undefined || v.base !== undefined)
    enforce(root, v.base, v.scope)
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
    const result = runAgent(root, target, { execute: v.execute })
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
    const server = await serve(app, port, source, report.existing)
    console.log('http://127.0.0.1:' + server.address().port)
    return
  }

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
    const source = prepareLoading(root, report)
    if (!vanilla || config.verify) run('verify')
    if (cmd === 'build') vanilla ? build(app, source) : run('build')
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
  console.error(e.message)
  process.exitCode = 1
})
