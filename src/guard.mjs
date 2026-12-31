import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, relative, sep } from 'node:path'

export function safe(root, file) {
  const parts = file.split('/')
  if (
    parts.some(
      (p, i) =>
        !p ||
        (p.startsWith('.') && !(i === 0 && p === '.intentframe')) ||
        /[\\:\0]/.test(p),
    )
  )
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
export const appDir = '.intentframe/app'
export const manifestFile = '.intentframe/manifest.json'
export const lockFile = '.intentframe/intent.lock.json'

export function expected(id, framework) {
  const path = id.slice('routes'.length)
  if (framework === 'vanilla') return ['src' + path + '/index.html']
  if (framework === 'next') return ['src/app' + path + '/page.tsx']
  if (framework === 'react')
    return [path ? 'src/pages' + path + '/index.tsx' : 'src/App.tsx']
  return []
}

export function existingFile(file) {
  return /^(?:(?:[\p{L}\p{N}-]+\/)*[\p{L}\p{N}-]+\.html|src\/App\.(?:js|jsx|tsx)|(?:src\/)?app\/(?:[\p{L}\p{N}-]+\/)*page\.(?:jsx?|tsx?))$/u.test(
    file,
  )
}

export function enforce(root, base, scope) {
  if (!base || !scope) throw Error('Supply both --base and --scope')
  const { paths, read } = changes(root, base)
  const manifest = JSON.parse(read(manifestFile))
  const allowed = new Set([lockFile])
  const assetDirs = []
  for (const id of scope.split(',')) {
    if (!/^routes(?:\/[\p{L}\p{N}_\[\]-]+)*$/u.test(id))
      throw Error('Invalid scope ' + id)
    for (const kind of ['tests', 'requirements'])
      allowed.add('.intentframe/' + kind + '/' + hash(id) + '.json')
    allowed.add('.intentframe/requirements/' + hash(id) + '.index.json')
    allowed.add('.intentframe/requirements/' + hash(id) + '.labels.json')
    const shared = id.startsWith('routes/_shared/')
    const spec = id + (shared ? '.md' : '/page.md')
    read(spec)
    allowed.add(spec)
    assetDirs.push(id + '/')
    for (const f of Object.hasOwn(manifest.owners, id)
      ? manifest.owners[id]
      : shared
        ? []
        : expected(id, manifest.framework)) {
      if (manifest.existing && existingFile(f)) {
        allowed.add(f)
        continue
      }
      safe(safe(root, appDir), f)
      allowed.add(appDir + '/' + f)
    }
  }
  const blocked = paths.filter((p) => {
    if (
      scope
        .split(',')
        .some(
          (id) =>
            p.startsWith('.intentframe/records/' + hash(id) + '/') &&
            /^[a-f0-9]{64}\.md$/.test(p.split('/').at(-1)) &&
            p.split('/').length === 4,
        )
    )
      return false
    if (allowed.has(p) || p.startsWith('.intentframe/changes/')) return false
    return !assetDirs.some(
      (d) =>
        p.startsWith(d) &&
        !p.endsWith('/page.md') &&
        (!p.slice(d.length).includes('/') ||
          p.startsWith(d + 'resources/') ||
          /^history\/v\d{3,}\.md$/.test(p.slice(d.length))),
    )
  })
  if (blocked.length) throw Error('Outside scope: ' + blocked.join(', '))
  return paths
}
