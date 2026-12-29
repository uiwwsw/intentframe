import { requestStatus } from './request-status.mjs'
import {
  readFileSync,
  existsSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  renameSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { safe, hash } from './guard.mjs'
import { history, evidence, archive, event } from './history.mjs'

// Portable summaries are not trusted verification results. Never restore a
// pass, write the app, or send imported notes to an agent automatically.
export function handoff(root, page, images = false) {
  const records = history(root, page.id)
  const changes = records
    .filter((r) => r.type === 'feedback')
    .map((r) => {
      const after = records.find(
        (x) => x.request === r.key && x.type === 'result',
      )
      const capture = records.find(
        (x) =>
          x.request === r.key &&
          x.type === 'capture' &&
          x.variant === r.variant,
      )
      const picture = (d) =>
        images && d ? evidence(root, page.id, d).toString('base64') : undefined
      return {
        at: r.at,
        request: r.key,
        originRequest: r.originRequest,
        ...requestStatus(r, records),
        files: r.additions?.map((a) => a.name),
        message: r.message,
        from: r.baseVersion,
        to: after?.version,
        before: picture(r.before),
        after: picture(capture?.actual),
      }
    })
  const pending = page.verification.items
    .filter((i) =>
      i.approved === undefined ? i.status !== 'pass' : !i.approved,
    )
    .map((i) => ({
      id: i.id,
      text: i.text,
      status: i.status,
      reason: i.reason,
      version: i.version,
      implementation: i.implementation,
      confirmed: i.confirmed,
      stale: i.stale,
    }))
  return { schema: 1, id: page.id, version: page.qa.key, pending, changes }
}
export function restore(root, page, input) {
  if (input.length > 64 * 1024 * 1024) throw Error('인계 파일이 너무 큽니다.')
  const data = JSON.parse(input)
  if (
    data.schema !== 1 ||
    data.id !== page.id ||
    !Array.isArray(data.changes) ||
    !Array.isArray(data.pending)
  )
    throw Error('인계할 페이지를 확인하세요.')
  const digest = hash(input)
  if (history(root, page.id).some((r) => r.transfer === digest))
    return '이미 가져온 기록입니다.'
  const text = (s) => (typeof s === 'string' ? s.slice(0, 4000) : '')
  const picture = (value) => {
    if (!value) return
    const bytes = Buffer.from(value, 'base64')
    if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
      throw Error('PNG 캡처만 지원합니다.')
    return archive(root, page.id, bytes)
  }
  const changes = data.changes.map((c) => ({
    message: text(c.message),
    kind: text(c.kind),
    label: text(c.label),
    request: text(c.request),
    originRequest: text(c.originRequest),
    files: Array.isArray(c.files) ? c.files.slice(0, 5).map(text) : [],
    from: text(c.from),
    to: text(c.to),
    before: picture(c.before),
    after: picture(c.after),
  }))
  const pending = data.pending.map((i) => text(i.text))
  event(root, page.id, {
    type: 'transfer',
    transfer: digest,
    version: text(data.version),
    changes,
    pending,
  })
  return '인계 기록을 추가했습니다. 현재 버전에서 다시 검증하세요.'
}

// Only refresh bundled runtime files, never replace the project or user config.
export function upgrade(root, accept) {
  const base = fileURLToPath(new URL('../', import.meta.url))
  const pkg = safe(root, '.intentframe/package.json')
  if (!existsSync(pkg)) throw Error('생성된 프로젝트에서만 실행하세요.')
  const pkgName = JSON.parse(readFileSync(pkg)).name
  if (pkgName !== 'create-intentframe' && pkgName !== '@uiwwsw/intentframe')
    throw Error('생성된 프로젝트에서만 실행하세요.')
  if (existsSync(safe(root, '.intentframe/running')))
    throw Error('진행 중인 작업을 먼저 종료하세요.')
  const files = [
    'bin/intent.mjs',
    ...readdirSync(safe(base, 'src'))
      .filter(
        (f) => f === 'map.css' || f === 'tree.css' || /^[a-z-]+\.mjs$/.test(f),
      )
      .map((f) => 'src/' + f),
  ]
  const changes = files.flatMap((file) => {
    const path = safe(root, '.intentframe/' + file),
      source = readFileSync(safe(base, file))
    if (existsSync(path) && readFileSync(path).equals(source)) return []
    return [{ file, path, source }]
  })
  if (accept) {
    for (const { file, path, source } of changes) {
      mkdirSync(dirname(path), { recursive: true })
      if (existsSync(path)) archive(root, 'runtime', readFileSync(path))
      const tmp = path + '.' + randomUUID()
      writeFileSync(tmp, source, {
        flag: 'wx',
        mode: file.startsWith('bin/') ? 0o755 : 0o644,
      })
      renameSync(tmp, path)
    }
  }
  return { applied: accept, files: changes.map((c) => c.file) }
}
