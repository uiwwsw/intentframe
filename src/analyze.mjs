import { readFileSync, existsSync } from 'node:fs'
import { dirname, posix } from 'node:path'
import { readOutline } from './outline.mjs'
import { loadProject, readDocument } from './config.mjs'
import {
  existingFile,
  digest,
  files,
  safe,
  appDir,
  expected,
  manifestFile,
  lockFile,
} from './guard.mjs'

const groups = ['routes']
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
  if (result.robots) {
    const flags = result.robots
      .toLowerCase()
      .split(/[,\s]+/)
      .filter(Boolean)
    if (
      flags.every((f) => ['index', 'noindex', 'follow', 'nofollow'].includes(f))
    )
      result.robots = flags.includes('noindex') ? 'noindex' : 'index'
  }
  return result
}

export function analyze(root, config = loadProject(root)) {
  const read = (f) => readFileSync(safe(root, f), 'utf8')
  const has = (f) => existsSync(safe(root, f))
  const mismatches = []
  const errors = [...config.errors],
    nodes = [],
    owners = new Map(),
    paths = new Map(),
    pending = []
  const manifest = JSON.parse(read(manifestFile))
  if (config.adapter !== 'custom' && config.adapter !== manifest.framework)
    errors.push('Framework changed. Migrate implementation and manifest first.')
  const tracked = new Set(['intent.md', manifestFile])
  const shared = (file) =>
    file.startsWith('routes/_shared/') &&
    file.endsWith('.md') &&
    !file.includes('/resources/')
  const briefs = files(root, 'routes').filter(
    (f) => shared(f) || (!f.includes('/resources/') && f.endsWith('/page.md')),
  )
  for (const file of ['intent.md', ...briefs]) {
    const global = file === 'intent.md'
    const id = global ? 'project' : idOf(file)
    const doc = global
      ? config
      : readDocument(read(file), file, config.settings)
    if (!global) errors.push(...doc.errors)
    const fields = doc.fields,
      status = {},
      resources = []
    if (fields.owns) errors.push(file + ' Ownership belongs in the manifest')
    const managed = Object.hasOwn(manifest.owners, id)
      ? manifest.owners[id]
      : shared(file) || global
        ? []
        : manifest.existing
          ? []
          : expected(id, config.adapter)
    fields.owns = managed.map((f) => {
      if (manifest.existing) {
        if (!existingFile(f)) throw Error('Unsupported source ' + f)
        safe(root, f)
        return f
      }
      safe(safe(root, appDir), f)
      return appDir + '/' + f
    })
    const node = {
      id,
      file,
      fields,
      status,
      resources,
      settings: doc.settings,
      overrides: doc.own,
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
      'plan',
      'api',
      'policy',
      'references',
      'acceptance',
    ]) {
      for (const value of fields[key] ?? []) {
        const links = [...value.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map(
          (m) => m[1],
        )
        if (key === 'requirements' && !links.length) {
          const urls = value.match(/https?:\/\/[^\s<>"\]]+/gi)
          if (urls) links.push(...urls)
        }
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
                briefs.includes(path)
              )
                node.dependencies.push(idOf(path))
            }
          }
        }
      }
    }
    for (const owned of fields.owns ?? []) {
      if (!has(owned)) pending.push({ id, file: owned })
      else tracked.add(owned)
      if (owners.has(owned))
        problem(
          'owns',
          'Conflict',
          owned + ' also owned by ' + owners.get(owned),
        )
      owners.set(owned, id)
    }
    if (global || shared(file)) continue
    const outline = readOutline(read(file))
    if (outline) node.outline = outline
    if (!outline && !fields.requirements?.length && fields.heading)
      fields.requirements = fields.heading
    if (manifest.existing && !managed.length)
      problem('owns', 'Missing', 'Connect a supported file in the manifest')
    if (!outline && !fields.design?.length && !fields.plan?.length)
      required('requirements')
    const path = single('path', id === 'routes' ? '/' : id.slice(6), 'Inferred')
    if (!/^\/(?:[\p{L}\p{N}_~\[\]-]+(?:\/[\p{L}\p{N}_~\[\]-]+)*)?$/u.test(path))
      problem('path', 'Conflict', path)
    if (paths.has(path))
      problem('path', 'Conflict', 'also used by ' + paths.get(path))
    paths.set(path, id)
    if (outline && outline.path !== path)
      problem('path', 'Conflict', '페이지 구성의 경로와 일치하지 않습니다.')
    const explicitTitle = fields.title?.length
    const title = single(
      'title',
      outline?.title ??
        fields.heading?.[0] ??
        fields.requirements
          ?.find((s) => !s.startsWith('![요청 이미지]('))
          ?.slice(0, 65) ??
        path,
      'Inferred',
    )
    const visibility = single('visibility', 'public')
    const priv = /^(private|비공개( 페이지)?|회원 전용)$/i.test(visibility)
    if (!priv && !/^(public|공개( 페이지)?)$/i.test(visibility))
      problem('visibility', 'Conflict', visibility)
    const indexing = single('robots', priv ? 'noindex' : 'index')
    const robots =
      { 허용: 'index', '허용하지 않음': 'noindex', 비허용: 'noindex' }[
        indexing
      ] ?? indexing
    if (!['index', 'noindex'].includes(robots) || (priv && robots === 'index'))
      problem('robots', 'Conflict', indexing)
    const description = fields.description?.length
      ? single('description')
      : undefined
    if (!fields.design?.length) {
      fields.design = config.fields.design ?? ['Use project styles']
      status.design = 'Default'
    }
    if (config.adapter === 'vanilla' && status.path !== 'Conflict') {
      const entry = manifest.existing
        ? path === '/'
          ? 'index.html'
          : fields.owns.includes(path.slice(1) + '.html')
            ? path.slice(1) + '.html'
            : path.slice(1) + '/index.html'
        : appDir + '/src' + path + (path === '/' ? '' : '/') + 'index.html'
      if (!fields.owns?.includes(entry)) problem('owns', 'Missing', entry)
      if (has(entry)) {
        const meta = metadata(read(entry))
        for (const [key, want] of Object.entries({
          title: explicitTitle ? title : undefined,
          description,
          robots,
        })) {
          if (
            want &&
            (meta[key] ?? (key === 'robots' ? 'index' : undefined)) !== want
          ) {
            problem(key, 'Conflict', entry + ' metadata differs')
            mismatches.push({ id, error: errors.at(-1) })
          }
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
  if (!manifest.existing && config.adapter !== 'custom')
    for (const file of files(root, appDir + '/src')) {
      if (!owners.has(file)) errors.push('Unowned implementation: ' + file)
    }
  const lock = Object.fromEntries(
    [...tracked].sort().map((file) => [file, digest(root, file)]),
  )
  const previous = has(lockFile) ? JSON.parse(read(lockFile)) : {}
  const drift = [
    ...new Set([...Object.keys(previous), ...Object.keys(lock)]),
  ].filter((f) => previous[f] !== lock[f])
  return {
    nodes,
    existing: !!manifest.existing,
    errors,
    mismatches,
    drift,
    lock,
    pending,
    settings: config.settings,
  }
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
          ['intent.md', manifestFile].includes(i),
      )
    )
      ids.add(node.id)
  }
  if (target && !ids.size) throw Error('Unknown target: ' + target)
  if (ids.has('project')) for (const n of report.nodes) ids.add(n.id)
  for (const id of ids)
    for (const n of report.nodes) if (n.dependencies.includes(id)) ids.add(n.id)
  return [...ids]
}
