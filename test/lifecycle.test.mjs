import {
  mkdtempSync,
  appendFileSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { strict as assert } from 'node:assert/strict'
import { describe, it, afterEach } from 'node:test'

const getTempDir = () =>
  mkdtempSync(resolve(process.env.SCRATCH_DIR || tmpdir(), 'intentframe-test-'))

const run = (cmd, args, opts = {}) =>
  spawnSync(cmd, args, { encoding: 'utf8', ...opts })

describe('lifecycle', () => {
  let tempDir
  afterEach(
    () =>
      tempDir &&
      existsSync(tempDir) &&
      rmSync(tempDir, { recursive: true, force: true }),
  )

  it('refuses creation when dir exists', () => {
    tempDir = getTempDir()
    const r = run('node', ['bin/create.mjs', tempDir])
    assert.notEqual(r.status, 0)
    assert.ok(r.stderr.includes('already exists'))
  })

  it('creates vanilla app then build', () => {
    tempDir = getTempDir()
    const appDir = resolve(tempDir, 'app')
    assert.equal(run('node', ['bin/create.mjs', appDir]).status, 0)
    assert.ok(existsSync(appDir))
    assert.ok(existsSync(resolve(appDir, 'package.json')))
    assert.ok(existsSync(resolve(appDir, '.intentframe/app/src/index.html')))
    assert.ok(existsSync(resolve(appDir, 'routes/page.md')))
    assert.ok(existsSync(resolve(appDir, '.intentframe/bin/intent.mjs')))

    const buildR = run('node', ['.intentframe/bin/intent.mjs', 'build'], {
      cwd: appDir,
    })
    assert.equal(buildR.status, 0, buildR.stderr)
    assert.ok(existsSync(resolve(appDir, '.intentframe/app/dist/index.html')))

    const stylePath = resolve(appDir, '.intentframe/app/src/style.css')
    appendFileSync(stylePath, '\n/* added */')
    const failBuild = run('node', ['.intentframe/bin/intent.mjs', 'build'], {
      cwd: appDir,
    })
    assert.notEqual(failBuild.status, 0)

    const syncR = run(
      'node',
      ['.intentframe/bin/intent.mjs', 'sync', '--accept'],
      { cwd: appDir },
    )
    assert.equal(syncR.status, 0, syncR.stderr)
  })

  it('blocks sync --accept on title mismatch', () => {
    tempDir = getTempDir()
    const appDir = resolve(tempDir, 'mismatched')
    assert.equal(run('node', ['bin/create.mjs', appDir]).status, 0)
    const pageMd = resolve(appDir, 'routes/page.md')
    const content = readFileSync(pageMd, 'utf8').replace(
      /title = (.+)/,
      'title = Mismatch',
    )
    writeFileSync(pageMd, content)
    const r = run('node', ['.intentframe/bin/intent.mjs', 'sync', '--accept'], {
      cwd: appDir,
    })
    assert.notEqual(r.status, 0)
    assert.ok(r.stderr.includes('title') || r.stderr.includes('Title'))
  })

  it('scaffolds react and next templates with tsx files', () => {
    tempDir = getTempDir()

    const reactDir = resolve(tempDir, 'react')
    assert.equal(
      run('node', ['bin/create.mjs', reactDir, '--template', 'react']).status,
      0,
    )
    assert.ok(existsSync(resolve(reactDir, '.intentframe/app/src/main.tsx')))
    assert.ok(existsSync(resolve(reactDir, '.intentframe/app/src/App.tsx')))
    assert.ok(existsSync(resolve(reactDir, '.intentframe/app/tsconfig.json')))

    const nextDir = resolve(tempDir, 'next')
    assert.equal(
      run('node', ['bin/create.mjs', nextDir, '--template', 'next']).status,
      0,
    )
    assert.ok(
      existsSync(resolve(nextDir, '.intentframe/app/src/app/layout.tsx')),
    )
    assert.ok(existsSync(resolve(nextDir, '.intentframe/app/src/app/page.tsx')))
  })
})
