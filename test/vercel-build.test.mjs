import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

test('demo builds from uploadable sources with private and unused files excluded', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'intentframe-vercel-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  // npm staging tests run on a Git archive without repository metadata.
  execFileSync('git', ['init', '-q'], { cwd })
  copyFileSync('.vercelignore', join(cwd, '.gitignore'))
  const files = execFileSync(
    'git',
    [
      '--git-dir=' + join(cwd, '.git'),
      '--work-tree=.',
      'ls-files',
      '-oz',
      '--exclude-from=.vercelignore',
      '--',
      'demo',
      'src',
      'scripts',
      'docs',
      'package.json',
    ],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean)
  assert.ok(!files.includes('docs/history.webp'))
  for (const file of files) {
    mkdirSync(join(cwd, dirname(file)), { recursive: true })
    copyFileSync(file, join(cwd, file))
  }
  execFileSync(process.execPath, ['scripts/build-demo.mjs'], { cwd })
  for (const source of [
    'docs/studio.webp',
    'demo/demo-sans.woff2',
    'demo/demo-sans-LICENSE.txt',
  ]) {
    assert.deepEqual(
      readFileSync(join(cwd, 'site-dist', source.split('/')[1])),
      readFileSync(source),
    )
  }
})
