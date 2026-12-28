#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { resolve, delimiter } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { analyze, impact } from '../src/analyze.mjs'
import { enforce, safe } from '../src/guard.mjs'
import { parse } from '../src/spec.mjs'
import { serve, build } from '../src/server.mjs'

const root = process.cwd()
async function main() {
  const {
    positionals: [cmd, target, ...extra],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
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
      'intent dev [--port N] | plan [id] | sync [--accept] | verify | build\nOptions: --json, --base <ref> --scope <id,id>',
    )
  if (
    !['dev', 'plan', 'sync', 'verify', 'build'].includes(cmd) ||
    extra.length ||
    (target && cmd !== 'plan') ||
    (v.accept && cmd !== 'sync')
  )
    throw Error('Invalid arguments. See intent --help')
  if (v.scope !== undefined || v.base !== undefined)
    enforce(root, v.base, v.scope, parse)
  const config = (await import(pathToFileURL(safe(root, 'intent.config.ts'))))
    .default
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
      stdio: v.json ? ['inherit', 2, 2] : 'inherit',
      env: {
        ...process.env,
        PATH: resolve('node_modules/.bin') + delimiter + process.env.PATH,
      },
    })
    if (proc.error) throw proc.error
    if (proc.status !== 0) throw Error(key + ' failed')
  }
  if (cmd === 'dev') {
    const port = Number(v.port ?? config.port ?? 3000)
    if (!Number.isInteger(port) || port < 0 || port > 65535)
      throw Error('Invalid port')
    if (!vanilla) return run('dev', v.port ? ['--port', String(port)] : [])
    const server = await serve(root, port)
    console.log('http://127.0.0.1:' + server.address().port)
    return
  }
  const report = analyze(root, config)
  const affected = impact(report, target)
  if (!report.errors.length && v.accept) {
    writeFileSync(
      safe(root, 'intent.lock.json'),
      JSON.stringify(report.lock, null, 2) + '\n',
    )
    report.drift = []
  }
  const { nodes, errors, drift } = report
  const ok = !errors.length && !drift.length
  if (ok && ['verify', 'build'].includes(cmd)) {
    if (!vanilla || config.verify) run('verify')
    if (cmd === 'build') vanilla ? build(root) : run('build')
  }
  if (v.json)
    console.log(
      JSON.stringify(
        { adapter: config.adapter, affected, nodes, errors, drift, ok },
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
    if (affected.length) console.log('Affected: ' + affected.join(', '))
    for (const msg of errors) console.error(msg)
    for (const file of drift) console.log('Drift: ' + file)
    if (ok) console.log(cmd + ' OK')
  }
  if (!ok && cmd !== 'plan') process.exitCode = 1
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
