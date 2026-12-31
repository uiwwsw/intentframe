import { hash, safe } from './guard.mjs'
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname } from 'node:path'

// This is a one-way projection. No shared record is used to authorize code,
// restore a pass, populate the prompt, or resolve a local file path.
const kinds = new Set([
  'verification',
  'review-note',
  'qa-case',
  'qa-result',
  'review',
  'feedback',
  'decision',
  'skill-run',
  'result',
  'feature-review',
  'comparison',
  'detail-change',
  'outline-saved',
  'requirements',
  'saved',
  'start',
  'clarification',
  'labels',
  'retention',
])
const digest = (s) =>
  typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) ? s : undefined
const number = (n) => (Number.isSafeInteger(n) ? n : undefined)
const status = (s) =>
  [
    'pass',
    'fail',
    'unknown',
    'pending',
    'review',
    'manual',
    'changes',
    'stale',
    'blocked',
    'implemented',
    'attempted',
    'complete',
    'partial',
  ].includes(s)
    ? s
    : undefined
const item = (s) =>
  typeof s === 'string' && /^REQ-[a-f0-9]{12}$/.test(s) ? s : undefined
const dir = (id) => '.intentframe/records/' + hash(id)
function summary(r) {
  const result = r.summary || r
  return {
    schema: 1,
    type: r.type,
    ...(r.type === 'review-note' && typeof r.excerpt === 'string'
      ? { excerpt: r.excerpt.slice(0, 1000), source: digest(r.source) }
      : {}),
    at: r.at,
    order:
      /^\d+-([a-f0-9]{16})-/.exec(r.key)?.[1] ||
      (/^[0-9a-f]{16}$/.test(r.order) ? r.order : ''),
    item: item(r.item),
    requirementVersion: number(r.requirementVersion),
    version: digest(result.version) || digest(r.revision),
    contract: digest(result.key),
    status: status(result.status),
    decision: ['confirm', 'implementation', 'approve'].includes(r.kind)
      ? r.kind
      : undefined,
    value: typeof r.value === 'boolean' ? r.value : status(r.value),
    reasonHash: r.note ? hash(r.note) : undefined,
    review: ['디자인', '기획', '기능'].includes(r.kind) ? r.kind : undefined,
    channel: ['user', 'browser'].includes(r.by) ? r.by : undefined,
    passed: typeof r.pass === 'boolean' ? r.pass : undefined,
    attempts: number(result.attempts),
    pixels: number(r.score?.changed),
    evidence: digest(r.actual),
    labelSet: Array.isArray(r.labels)
      ? r.labels.filter((v) => ['기획', '디자인', '개발'].includes(v))
      : undefined,
    request: typeof r.request === 'string' ? hash(r.request) : undefined,
    sources: r.manifest?.map((m) => ({
      digest: digest(m.digest),
      delivery: [
        'text',
        'image',
        'extracted-text',
        'link-only',
        'reference',
      ].includes(m.status)
        ? m.status
        : undefined,
    })),
    skills: r.bindings?.map((b) => ({
      digest: digest(b.skill?.digest || b.digest),
      version: number(b.skill?.version),
    })),
    outcomes: (result.items || result.outcomes)
      ?.filter((i) => item(i.id))
      .map((i) => ({
        id: i.id,
        version: number(i.version),
        status: status(i.status),
        basis: digest(i.basis),
      })),
  }
}
export function publishRecord(root, row) {
  if (!kinds.has(row.type) || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(row.at)) return
  const path = safe(root, dir(row.id) + '/' + hash(row.key) + '.md')
  if (existsSync(path)) return
  const data = summary(row)
  const lines = [
    '# ' + row.type + ' · ' + row.at,
    '',
    '과거 기록 · 현재 통과 판정에 사용하지 않습니다.',
    data.status || '',
    ...(data.excerpt ? ['    ' + data.excerpt.replace(/[\r\n]/g, ' ')] : []),
    ...(data.outcomes || []).map(
      (i) =>
        '- ' +
        i.id +
        ' · v' +
        (i.version || 1) +
        ' · ' +
        (i.status || '확인 필요'),
    ),
    '',
    '~~~json',
    JSON.stringify(data, null, 2),
    '~~~',
    '',
  ]
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, lines.join('\n'), { flag: 'wx', mode: 0o600 })
}
export function records(root, id) {
  const dirPath = safe(root, dir(id))
  if (!existsSync(dirPath)) return []
  return readdirSync(dirPath)
    .filter((name) => /^[a-f0-9]{64}\.md$/.test(name))
    .flatMap((name) => {
      try {
        const path = safe(root, dir(id) + '/' + name)
        if (statSync(path).size > 256000) return []
        const text = readFileSync(path, 'utf8')
        const data = JSON.parse(text.split('~~~json\n')[1].split('\n~~~')[0])
        if (!kinds.has(data.type) || typeof data.at !== 'string') return []
        return [
          summary({
            ...data,
            kind: data.review || data.decision,
            by: data.channel,
            bindings: data.skills?.map((s) => ({ skill: s })),
          }),
        ]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.at.localeCompare(a.at) || b.order.localeCompare(a.order))
}
export function gitStatus(root, id) {
  const file = dir(id) + '/sample.md'
  const run = (args) =>
    spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 2000 })
  const ignored = run(['check-ignore', '--no-index', '-q', '--', file])
  if (ignored.status === 0)
    return 'Git 제외 규칙이 있습니다. 사용자 규칙은 유지합니다.'
  if (ignored.status !== 1) return 'Git 저장소 상태를 확인할 수 없습니다.'
  const tracked = run(['ls-files', '--', dir(id)])
  return (
    'Git 공유 가능 · 추적 중 ' +
    (tracked.stdout || '').split('\n').filter(Boolean).length +
    '개 · 커밋 후 공유됩니다.'
  )
}
