import {
  existsSync,
  readFileSync,
  writeFileSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { safe, hash } from './guard.mjs'
import { history, event, evidence } from './history.mjs'
import { sensitive } from './sources.mjs'
import { records, publishRecord, gitStatus } from './records.mjs'

const pathFor = (root, id, digest) =>
  safe(root, '.intentframe/qa/history/' + hash(id) + '/' + digest)
const limit = 12 * 1024 * 1024
function plan(root, page, rows, mode) {
  const protectedIds = new Set(),
    candidates = new Map(),
    seen = new Set()
  const protect = (value) => {
    for (const key of JSON.stringify(value).match(/[0-9a-f]{64}/g) || [])
      protectedIds.add(key)
  }
  const referenced = new Set()
  for (const r of rows)
    for (const key of [
      r.record,
      r.comparison,
      ...(r.records || []),
      ...(r.firstRecords || []),
    ])
      if (key) referenced.add(key)
  const current = new Set(
    [page.qa, ...page.variants].map((q) => q.capture?.record),
  )
  let index = 0
  for (const row of rows) {
    if (!['capture', 'comparison'].includes(row.type)) {
      protect(row)
      continue
    }
    const { actual, pair, returnImage, ...meta } = row
    protect(meta)
    const view = JSON.stringify([row.type, row.variant, row.item])
    index++
    if (
      index <= 5 ||
      referenced.has(row.key) ||
      row.version === page.qa.key ||
      current.has(row.key) ||
      !seen.has(view) ||
      mode === 'keep' ||
      (mode === 'checkpoints' && index % 10 === 0)
    ) {
      protect(row)
      seen.add(view)
      continue
    }
    for (const digest of [actual, pair, returnImage]) {
      if (!/^[a-f0-9]{64}$/.test(digest)) continue
      candidates.set(digest, { digest, at: row.at })
    }
  }
  // Never prune an image still used by a current page, attachment or test.
  protect(page.resources)
  protect(page.qa)
  protect(page.variants)
  const entries = []
  let bytes = 0
  for (const entry of candidates.values()) {
    if (protectedIds.has(entry.digest)) continue
    const path = pathFor(root, page.id, entry.digest)
    if (!existsSync(path)) continue
    const st = statSync(path)
    if (!st.isFile() || st.nlink !== 1 || bytes + st.size > limit) continue
    const data = evidence(root, page.id, entry.digest)
    if (data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') continue
    entries.push({ ...entry, bytes: st.size })
    bytes += st.size
  }
  return {
    entries,
    bytes,
    token: hash(
      JSON.stringify([page.id, page.qa.key, rows[0]?.key, entries, mode]),
    ),
  }
}
export function manage(root, pages, b) {
  const page = pages.find((p) => p.qa && p.id === b.page)
  if (!page || !['keep', 'checkpoints', 'recent'].includes(b.mode))
    throw Error('페이지와 보존 방식을 확인하세요.')
  const rows = history(root, page.id)
  const action = b.operation
  const notes = [
    ...rows
      .filter((r) => ['decision', 'feature-review'].includes(r.type) && r.note)
      .map((r) => ({ item: r.item, source: hash(r.key), excerpt: r.note })),
    ...(page.decisions || [])
      .filter((d) => d.decisionSource === 'agent')
      .map((d) => ({
        item: d.requirementId,
        source: hash(d.runId + '|' + d.requirementId + '|' + d.skillDigest),
        excerpt: [
          d.skillId + ' v' + d.skillVersion,
          d.decision,
          d.rationale,
        ].join(' · '),
      })),
  ]
    .map((n) => ({
      ...n,
      excerpt: n.excerpt.replace(/[\r\n]/g, ' ').slice(0, 1000),
    }))
    .filter(
      (n) =>
        !sensitive(n.excerpt) &&
        !/(?:https?:|[\w.-]+@[\w.-]+\.\w+|\b01\d-?\d{3,4}-?\d{4}\b|~~~|[\x00-\x1f])/.test(
          n.excerpt,
        ) &&
        !rows.some((r) => r.type === 'review-note' && r.source === n.source),
    )
  if (action === 'share') {
    const note = notes.find(
      (n) => n.source === b.source && n.excerpt === b.excerpt,
    )
    if (b.confirmed !== true || !note)
      throw Error('공유할 근거를 다시 확인하세요.')
    event(root, page.id, { type: 'review-note', ...note })
    return { shared: true }
  }
  if (action === 'migrate') {
    if (b.confirmed !== true) throw Error('기록 공유 범위를 확인하세요.')
    for (const r of rows) publishRecord(root, r)
  }
  const selection = plan(root, page, rows, b.mode)
  if (action === 'preview' || action === 'migrate')
    return {
      ...selection,
      records: records(root, page.id),
      git: gitStatus(root, page.id),
      local: rows.length,
      notes,
    }
  if (action === 'restore') {
    if (
      b.confirmed !== true ||
      b.backup?.id !== page.id ||
      !Array.isArray(b.backup.files)
    )
      throw Error('복원할 페이지를 확인하세요.')
    const removed = new Set(
      rows.filter((r) => r.type === 'retention').flatMap((r) => r.removed),
    )
    const files = b.backup.files.map(({ digest, data }) => {
      const bytes = Buffer.from(data, 'base64')
      if (!removed.has(digest) || hash(bytes) !== digest)
        throw Error('백업의 원본 해시가 일치하지 않습니다.')
      return { path: pathFor(root, page.id, digest), bytes }
    })
    for (const f of files)
      if (!existsSync(f.path))
        writeFileSync(f.path, f.bytes, { flag: 'wx', mode: 0o600 })
    return { restored: files.length }
  }
  if (!selection.entries.length || selection.token !== b.token)
    throw Error('기록이 바뀌었습니다. 다시 미리보기를 확인하세요.')
  const backup = {
    id: page.id,
    files: selection.entries.map((e) => ({
      digest: e.digest,
      data: evidence(root, page.id, e.digest).toString('base64'),
    })),
  }
  if (action === 'backup') return { backup }
  if (
    action !== 'prune' ||
    b.confirmed !== true ||
    hash(JSON.stringify(backup)) !== b.backupHash
  )
    throw Error('백업을 저장한 뒤 선택 범위를 확인하세요.')
  event(root, page.id, {
    type: 'retention',
    removed: selection.entries.map((e) => e.digest),
    bytes: selection.bytes,
  })
  for (const { digest } of selection.entries)
    unlinkSync(pathFor(root, page.id, digest))
  return { bytes: selection.bytes }
}
