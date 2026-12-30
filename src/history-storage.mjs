import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  lstatSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { safe } from './guard.mjs'

export const validLimits = [0, 100, 500, 1024, 5120]

// Count each content-addressed attachment once, even if several runs reference it.
function size(dir, filter, descend = false) {
  if (!existsSync(dir)) return 0
  let bytes = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name)
    if (descend && entry.isDirectory() && /^[a-f0-9]{64}$/.test(entry.name))
      bytes += size(file, filter)
    else if (entry.isFile() && filter.test(entry.name))
      bytes += lstatSync(file, { throwIfNoEntry: false })?.size || 0
  }
  return bytes
}

export function historyStorage(root, pages, limitMB) {
  const path = safe(root, '.intentframe/qa/history-limit.json')
  if (limitMB !== undefined) {
    if (!validLimits.includes(limitMB)) throw Error('용량 설정을 확인하세요.')
    mkdirSync(dirname(path), { recursive: true })
    const tmp = path + '.' + randomUUID() + '.tmp'
    writeFileSync(tmp, JSON.stringify(limitMB), { flag: 'wx', mode: 0o600 })
    renameSync(tmp, path)
  } else {
    const saved = existsSync(path)
      ? Number(readFileSync(path, 'utf8'))
      : undefined
    limitMB = validLimits.includes(saved) ? saved : 1024
  }
  let bytes = size(safe(root, '.intentframe/qa/history'), /./, true)
  for (const page of pages)
    if (page.qa)
      bytes += size(safe(root, page.id + '/history'), /^v\d{3,}\.md$/)
  return {
    bytes,
    limitMB,
    warning: limitMB > 0 && bytes >= limitMB * 1024 * 1024,
  }
}
