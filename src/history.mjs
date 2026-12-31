import { publishRecord } from './records.mjs'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  statSync,
  renameSync,
  readdirSync,
} from 'node:fs'
import { requestImage } from './request-image.mjs'
import { randomUUID } from 'node:crypto'
import { safe, hash } from './guard.mjs'

const dir = (id) => '.intentframe/qa/history/' + hash(id)
export function archive(root, id, bytes) {
  const base = dir(id)
  mkdirSync(safe(root, base), { recursive: true })
  const digest = hash(bytes)
  const path = safe(root, base + '/' + digest)
  if (!existsSync(path)) writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 })
  return digest
}
export function event(root, id, fields) {
  const base = dir(id)
  mkdirSync(safe(root, base), { recursive: true })
  // Preserve write order when an original, a save and its QA share one millisecond.
  const now = Date.now()
  const tick = process.hrtime.bigint().toString(16).padStart(16, '0')
  const key = now + '-' + tick + '-' + randomUUID()
  const record = { ...fields, key, id, at: new Date(now).toISOString() }
  const temp = safe(root, base + '/' + key + '.tmp')
  writeFileSync(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 })
  renameSync(temp, safe(root, base + '/' + key + '.json'))
  publishRecord(root, record)
  return record
}
export function history(root, id) {
  const base = dir(id)
  if (!existsSync(safe(root, base))) return []
  return readdirSync(safe(root, base))
    .filter((f) => /^\d+-[0-9a-f-]+\.json$/.test(f))
    .sort()
    .reverse()
    .map((f) => JSON.parse(readFileSync(safe(root, base + '/' + f), 'utf8')))
}
export function evidence(root, id, digest) {
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest))
    throw Error('잘못된 기록입니다.')
  const path = safe(root, dir(id) + '/' + digest)
  if (!existsSync(path))
    throw Object.assign(
      Error(
        '원본 기록이 없습니다. 보관한 캡처라면 프로젝트 설정에서 백업을 복원하세요.',
      ),
      { code: 'ENOENT' },
    )
  const bytes = readFileSync(path)
  if (hash(bytes) !== digest) throw Error('기록 파일이 변경되었습니다.')
  return bytes
}
export function brief(root, project, node) {
  const id = node.id
  const plans = [...project.resources, ...node.resources]
    .filter((r) => ['plan', 'design'].includes(r.key) || requestImage(r))
    .map((r) => {
      if (!r.file) return { url: r.url }
      const path = safe(root, r.file)
      if (statSync(path).size > 20 * 1024 * 1024)
        return { name: r.file, skipped: true }
      return {
        name: r.file,
        kind: r.key,
        digest: archive(root, id, readFileSync(path)),
      }
    })
  return {
    plans,
    brief: archive(root, id, readFileSync(safe(root, node.file))),
    project: archive(root, id, readFileSync(safe(root, project.file))),
  }
}
