import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, relative, sep } from 'node:path'

export function safe(root, file) {
  const parts = file.split('/')
  if (parts.some((p) => !p || p.startsWith('.') || /[\\:\0]/.test(p)))
    throw Error('Unsafe path: ' + file)
  let path = root
  for (const part of parts) {
    path = resolve(path, part)
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('Symlink: ' + file)
  }
  return path
}

export function files(root, dir = '') {
  const path = dir ? safe(root, dir) : root
  if (!lstatSync(path, { throwIfNoEntry: false })) return []
  return readdirSync(path, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e) => {
      if (e.name.startsWith('.') || ['node_modules', 'dist'].includes(e.name))
        return []
      const name = relative(root, resolve(path, e.name)).split(sep).join('/')
      if (e.isDirectory()) return files(root, name)
      if (!e.isFile()) throw Error('Unsupported file: ' + name)
      return [name]
    })
}

export const hash = (value) => createHash('sha256').update(value).digest('hex')
export const digest = (root, file) => hash(readFileSync(safe(root, file)))

export function changes(root, base) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  if (git('rev-parse', '--show-prefix').trim())
    throw Error('Run from repository root')
  const ref = git(
    'rev-parse',
    '--verify',
    '--end-of-options',
    base + '^{commit}',
  ).trim()
  const paths = new Set(
    [
      ...git('diff', '--no-renames', '--name-only', '-z', ref, '--').split(
        '\0',
      ),
      ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
    ].filter(Boolean),
  )
  const read = (file) => git('show', ref + ':' + file)
  return { paths: [...paths], read }
}

// PR scope comes from the trusted invocation, never a file in the proposed change.
export function enforce(root, base, scope, parse) {
  if (!base || !scope) throw Error('Supply both --base and --scope')
  const { paths, read } = changes(root, base)
  const allowed = new Set(['intent.lock.json'])
  const prefixes = ['changes/']
  for (const id of scope.split(',')) {
    if (
      !/^(routes|components|services|policies)\/[\w-]+(?:\/[\w-]+)*$/.test(id)
    )
      throw Error('Invalid scope ' + id)
    const spec = id + (id.startsWith('routes/') ? '/page.md' : '.md')
    const before = parse(read(spec))
    const after = parse(readFileSync(safe(root, spec), 'utf8'))
    if (JSON.stringify(before.owns) !== JSON.stringify(after.owns))
      throw Error('Ownership changed: ' + id)
    allowed.add(spec)
    prefixes.push(id + '/resources/')
    for (const file of before.owns ?? []) {
      safe(root, file)
      allowed.add(file)
    }
  }
  const blocked = paths.filter(
    (p) => !allowed.has(p) && !prefixes.some((dir) => p.startsWith(dir)),
  )
  if (blocked.length) throw Error('Outside scope: ' + blocked.join(', '))
  return paths
}
