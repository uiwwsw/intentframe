import { readFileSync, existsSync } from 'node:fs'
import { dirname, posix } from 'node:path'
import { parse } from './spec.mjs'
import { digest, files, safe } from './guard.mjs'

const groups = ['routes', 'components', 'services', 'policies']
const idOf = (f) => f.replace(/\/page\.md$|\.md$/, '')
const match = (s, re) => s?.match(re)?.[1]
const clean = (s) =>
  s
    ?.replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim()

function metadata(html) {
  const head = html.split(/<\/head>/i)[0].replace(/<!--[\s\S]*?-->/g, '')
  const result = {
    title: clean(match(head, /<title[^>]*>([\s\S]*?)<\/title>/i)),
  }
  for (const tag of head.match(/<meta\s[^>]+>/gi) ?? []) {
    const name = match(tag, /\bname\s*=\s*["']([^"']+)["']/i)?.toLowerCase()
    if (['description', 'robots'].includes(name))
      result[name] = clean(tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2])
  }
  return result
}

export function analyze(root, config = {}) {
  const read = (f) => readFileSync(safe(root, f), 'utf8')
  const has = (f) => existsSync(safe(root, f))
  const errors = [],
    nodes = [],
    owners = new Map(),
    paths = new Map()
  const tracked = new Set()
  for (const f of ['project.md', 'intent.config.ts']) if (has(f)) tracked.add(f)
  for (const group of groups)
    for (const file of files(root, group)) {
      if (
        file.includes('/resources/') ||
        !(group === 'routes' ? file.endsWith('/page.md') : file.endsWith('.md'))
      )
        continue
      const id = idOf(file),
        fields = parse(read(file)),
        status = {},
        resources = []
      const node = {
        id,
        file,
        fields,
        status,
        resources,
        dependencies: (fields.dependencies ?? []).map(idOf),
      }
      nodes.push(node)
      tracked.add(file)
      function problem(key, state, message) {
        status[key] = state
        errors.push(id + ' ' + state + ' ' + key + ': ' + message)
      }
      for (const key of Object.keys(fields)) status[key] = 'Provided'
      for (const key of ['conflict', 'missing', '충돌', '누락'])
        if (fields[key]?.length)
          problem(
            key,
            ['missing', '누락'].includes(key) ? 'Missing' : 'Conflict',
            fields[key].join(', '),
          )
      if (fields.inferred || fields['추론']) status.inferred = 'Inferred'
      function required(key) {
        if (!fields[key]?.length) problem(key, 'Missing', 'required')
      }
      function single(key, fallback, state = 'Default') {
        if (!fields[key]?.length && fallback) {
          fields[key] = [fallback]
          status[key] = state
        }
        required(key)
        if (new Set(fields[key]).size > 1)
          problem(key, 'Conflict', fields[key].join(' / '))
        return fields[key]?.[0]
      }
      for (const key of [
        'requirements',
        'design',
        'api',
        'policy',
        'references',
        'acceptance',
      ]) {
        for (const value of fields[key] ?? []) {
          const links = [...value.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map(
            (m) => m[1],
          )
          for (const ref of links.length
            ? links
            : [value.replace(/^[^:]+:\s+(?=https?:\/\/|\.\/)/, '')]) {
            if (/^https?:\/\//i.test(ref)) {
              try {
                new URL(ref)
                resources.push({ key, url: ref })
              } catch {
                problem(key, 'Conflict', 'invalid URL ' + ref)
              }
            } else if (
              /^(?:\.{1,2}\/|assets\/|resources\/|routes\/|components\/|policies\/|services\/)/.test(
                ref,
              )
            ) {
              const path = posix.normalize(
                /^(?:\.|resources\/)/.test(ref)
                  ? posix.join(dirname(file), ref)
                  : ref,
              )
              if (!has(path)) problem(key, 'Missing', path)
              else {
                resources.push({ key, file: path })
                tracked.add(path)
                if (
                  path.endsWith('.md') &&
                  !path.includes('/resources/') &&
                  groups.includes(path.split('/')[0])
                )
                  node.dependencies.push(idOf(path))
              }
            }
          }
        }
      }
      for (const owned of fields.owns ?? []) {
        if (!has(owned)) problem('owns', 'Missing', owned)
        else tracked.add(owned)
        if (owners.has(owned))
          problem(
            'owns',
            'Conflict',
            owned + ' also owned by ' + owners.get(owned),
          )
        owners.set(owned, id)
      }
      if (group !== 'routes') continue
      for (const key of ['requirements', 'acceptance', 'owns']) required(key)
      const path = single(
        'path',
        id === 'routes/home' ? '/' : id.slice(6),
        'Inferred',
      )
      if (!/^\/(?:[\p{L}\p{N}_~-]+(?:\/[\p{L}\p{N}_~-]+)*)?$/u.test(path))
        problem('path', 'Conflict', path)
      if (paths.has(path))
        problem('path', 'Conflict', 'also used by ' + paths.get(path))
      paths.set(path, id)
      const title = single('title')
      const visibility = single('visibility', 'public')
      const priv = /^(private|비공개( 페이지)?|회원 전용)$/i.test(visibility)
      if (!priv && !/^(public|공개( 페이지)?)$/i.test(visibility))
        problem('visibility', 'Conflict', visibility)
      const indexing = single('robots', priv ? 'noindex' : 'index')
      const robots =
        { 허용: 'index', '허용하지 않음': 'noindex', 비허용: 'noindex' }[
          indexing
        ] ?? indexing
      if (
        !['index', 'noindex'].includes(robots) ||
        (priv && robots === 'index')
      )
        problem('robots', 'Conflict', indexing)
      const description =
        robots === 'index' ? single('description') : fields.description?.[0]
      if (!fields.design?.length) {
        fields.design = ['Use project styles']
        status.design = 'Default'
      }
      if (config.adapter === 'vanilla' && status.path !== 'Conflict') {
        const entry = 'src' + path + (path === '/' ? '' : '/') + 'index.html'
        if (!fields.owns?.includes(entry)) problem('owns', 'Missing', entry)
        if (has(entry)) {
          const meta = metadata(read(entry))
          for (const [key, want] of Object.entries({
            title,
            description,
            robots,
          })) {
            if (
              want &&
              (meta[key] ?? (key === 'robots' ? 'index' : undefined)) !== want
            )
              problem(key, 'Conflict', entry + ' metadata differs')
          }
        }
      }
    }
  if (!paths.size) errors.push('Missing routes/*/page.md')
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const done = new Set(),
    stack = new Set()
  function visit(id) {
    if (stack.has(id)) {
      errors.push('Dependency cycle: ' + [...stack, id].join(' -> '))
      return
    }
    if (done.has(id)) return
    if (!byId.has(id)) {
      errors.push('Missing dependency ' + id)
      return
    }
    stack.add(id)
    byId.get(id).dependencies.forEach(visit)
    stack.delete(id)
    done.add(id)
  }
  nodes.forEach((n) => visit(n.id))
  if (config.adapter !== 'custom')
    for (const file of files(root, 'src')) {
      if (!owners.has(file)) errors.push('Unowned implementation: ' + file)
    }
  const lock = Object.fromEntries(
    [...tracked].sort().map((file) => [file, digest(root, file)]),
  )
  const previous = has('intent.lock.json')
    ? JSON.parse(read('intent.lock.json'))
    : {}
  const drift = [
    ...new Set([...Object.keys(previous), ...Object.keys(lock)]),
  ].filter((f) => previous[f] !== lock[f])
  return { nodes, errors, drift, lock }
}

export function impact(report, target) {
  const ids = new Set(),
    inputs = target ? [target] : report.drift
  for (const node of report.nodes) {
    const files = [
      node.file,
      ...(node.fields.owns ?? []),
      ...node.resources.map((r) => r.file),
    ]
    if (
      inputs.some(
        (i) =>
          i === node.id ||
          files.includes(i) ||
          ['project.md', 'intent.config.ts'].includes(i),
      )
    )
      ids.add(node.id)
  }
  if (target && !ids.size) throw Error('Unknown target: ' + target)
  for (const id of ids)
    for (const n of report.nodes) if (n.dependencies.includes(id)) ids.add(n.id)
  return [...ids]
}
