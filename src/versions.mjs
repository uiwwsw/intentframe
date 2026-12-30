import { randomUUID } from 'node:crypto'
import {
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { safe, hash } from './guard.mjs'
import { evidence, history } from './history.mjs'
import { requirementTree } from './tree-model.mjs'
import { diffVersions } from './version-diff.mjs'
import { contractInput } from './contract.mjs'
import { readOutline } from './outline.mjs'
import { document } from './spec.mjs'

const folder = (page) => page.id + '/history'
const filename = (n) => 'v' + String(n).padStart(3, '0') + '.md'
const marker = '<!-- intentframe:version '
const labels = { add: '추가', remove: '삭제', edit: '수정', move: '이동' }
const clean = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('\n', '\n> ')

function snapshot(page, files) {
  const pack = ({ item, children }) => ({
    id: item.id,
    text: item.text,
    expected: item.expected || '',
    children: children.map(pack),
  })
  const items = requirementTree(page).map(pack)
  const original = ['requirements', 'acceptance', 'scenario']
    .flatMap((k) => page.fields[k] || [])
    .join('\n')
  const title = page.outline?.title || page.fields.title?.[0] || page.id
  const attachments = files.map((f) => f.name)
  const identity = hash(JSON.stringify([title, original, files, items]))
  return {
    identity,
    featureVersions: Object.fromEntries(
      page.verification.items
        .filter((i) => i.origin === 'outline')
        .map((i) => [i.id, i.version || 1]),
    ),
    title,
    original,
    items,
    attachments,
    files,
    markdown: page.text,
    brief: hash(page.text),
  }
}

function describe(change) {
  const render = (x) =>
    [...x.path, x.text].join(' › ') +
    (change.kind === 'move'
      ? ' (' + (x.index + 1) + ')'
      : x.expected
        ? ' · ' + x.expected
        : '')
  return (
    labels[change.kind] +
    ' · ' +
    [change.before, change.after].filter(Boolean).map(render).join(' → ')
  )
}

function markdown(v, previous) {
  const lines = [
    '# ' + clean(v.title) + ' · v' + v.number,
    '',
    v.at,
    '',
    '## 변경 요청',
    '',
    '> ' + clean(v.request),
    '',
    '## 변경 내역',
    '',
  ]
  const changes = diffVersions(previous?.items, v.items)
  for (const c of changes) lines.push('- ' + clean(describe(c)))
  if (previous && v.original !== previous.original)
    lines.push('- 요청 원문 변경')
  if (previous && JSON.stringify(v.files) !== JSON.stringify(previous.files))
    lines.push('- 첨부 자료 변경')
  if (previous && previous.title !== v.title) lines.push('- 페이지 이름 변경')
  lines.push('', '## 전체 요구사항', '')
  function visit(items, pad) {
    for (const i of items) {
      lines.push(pad + '- ' + clean(i.text))
      if (i.expected) lines.push(pad + '  > ' + clean(i.expected))
      visit(i.children, pad + '    ')
    }
  }
  visit(v.items, '')
  lines.push('', '## 요청 원문', '', '> ' + clean(v.original))
  for (const file of v.attachments) lines.push('- ' + clean(file))
  lines.push('', '명세 ID · ' + v.brief, '')
  const body = lines.join('\n') + '\n'
  const data = JSON.stringify(v)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
  return body + marker + hash(body + data) + ' ' + data + ' -->\n'
}

function numbers(root, page) {
  const path = safe(root, folder(page))
  if (!existsSync(path)) return []
  return readdirSync(path)
    .filter((f) => /^v\d{3,}\.md$/.test(f))
    .map((f) => Number(f.slice(1, -3)))
    .sort((a, b) => a - b)
}

function read(root, page, number) {
  const file = folder(page) + '/' + filename(number)
  const text = readFileSync(safe(root, file), 'utf8').replaceAll('\r\n', '\n')
  const offset = text.lastIndexOf(marker)
  const line = text.slice(offset + marker.length).trimEnd()
  const json = line.slice(65, -4)
  if (
    offset < 0 ||
    !line.endsWith(' -->') ||
    hash(text.slice(0, offset) + json) !== line.slice(0, 64)
  )
    throw Error('변경 이력 파일을 확인하세요. ' + file)
  const version = JSON.parse(json)
  if (version.number !== number || version.page !== page.id)
    throw Error('버전 경로가 일치하지 않습니다. ' + file)
  return version
}

// Commit an immutable snapshot without replacing an existing version, even
// when another Studio is open. History is outside the active spec and lock.
function append(root, page, previous, current, at, request) {
  if (previous?.identity === current.identity) return previous
  const dir = folder(page)
  mkdirSync(safe(root, dir), { recursive: true })
  const number = (previous?.number || 0) + 1
  const next = { page: page.id, number, at, request, ...current }
  const tmp = safe(root, dir + '/' + randomUUID() + '.part')
  writeFileSync(tmp, markdown(next, previous), { flag: 'wx', mode: 0o600 })
  try {
    linkSync(tmp, safe(root, dir + '/' + filename(number)))
  } catch (e) {
    if (
      e.code === 'EEXIST' &&
      read(root, page, number).identity === current.identity
    )
      return read(root, page, number)
    throw e
  } finally {
    unlinkSync(tmp)
  }
  return next
}

function requestFor(rows, row, current, previous) {
  const request =
    row?.request &&
    rows.find((r) => r.key === row.request && r.type === 'feedback')
  if (request?.message) return request.message
  if (!previous) return current.original || '최초 요구사항'
  if (row?.type === 'outline-saved') return '요구사항 트리 저장'
  return current.original !== previous.original
    ? current.original || '요청 원문 삭제'
    : '명세 변경'
}

// Recover only actual saved briefs, never proposals, rejected drafts or current
// copies of old attachments. A missing archive is not a historical fact.
function importBriefs(root, page, rows) {
  let previous,
    prior = []
  const records = []
  for (const row of [...rows].reverse()) {
    if (
      !row.brief ||
      !['start', 'original', 'saved', 'outline-saved'].includes(row.type)
    )
      continue
    if (records.at(-1)?.brief !== row.brief) records.push(row)
  }
  if (records.at(-1)?.brief === page.rev) records.pop()
  for (const row of records) {
    let old
    try {
      const text = evidence(root, page.id, row.brief).toString('utf8')
      const fields = document(text).fields
      const outline = readOutline(text)
      if (!outline && !fields.requirements?.length && fields.heading)
        fields.requirements = fields.heading
      const resources = (row.plans || []).map((r) => ({
        key: r.kind || 'plan',
        file: r.name,
        url: r.url,
        digest: r.digest,
      }))
      const node = {
        id: page.id,
        file: page.file,
        fields,
        text,
        outline,
        resources,
        settings: {},
      }
      if (row.project) {
        const data = document(
          evidence(root, page.id, row.project).toString('utf8'),
        )
        for (const { key, value } of [
          ...data.entries,
          ...document(text).entries,
        ])
          if (
            ['output', 'lifecycleTest', 'monkeyTest', 'pixelPerfect'].includes(
              key,
            )
          )
            node.settings[key] = key === 'output' ? value : value === 'true'
      }
      node.settings.lifecycleTest ??= true
      const input = contractInput(
        root,
        { resources: [], text: '' },
        node,
        false,
        {
          items: prior,
          plan: (r) => evidence(root, page.id, r.digest).toString('utf8'),
        },
      )
      prior = input.items
      if (
        !outline &&
        !resources.length &&
        !fields.requirements?.length &&
        !fields.acceptance?.length &&
        !fields.scenario?.length
      )
        continue
      old = snapshot(
        { ...node, verification: input },
        resources.map((r) => ({ name: r.file || r.url, digest: r.digest })),
      )
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    previous = append(
      root,
      page,
      previous,
      old,
      row.at,
      requestFor(rows, row, old, previous),
    )
  }
  return previous
}

export function rememberVersion(root, page, project, lock) {
  const files = [...project.resources, ...page.resources].map((r) => ({
    name: r.file || r.url,
    digest: lock[r.file],
  }))
  const current = snapshot(page, files)
  page.requirementIdentity = current.identity
  const latest = numbers(root, page).at(-1)
  let previous = latest && read(root, page, latest)
  if (previous?.identity === current.identity) return previous.number
  const rows = history(root, page.id)
  if (!previous) previous = importBriefs(root, page, rows)
  if (!previous && !page.outline && !files.length && !current.original) return
  const candidates = rows.filter(
    (r) => r.brief === page.rev && (!previous || r.at >= previous.at),
  )
  const match =
    candidates.find((r) => ['saved', 'outline-saved'].includes(r.type)) ||
    candidates.findLast((r) => r.type === 'start')
  const next = append(
    root,
    page,
    previous,
    current,
    match?.at || new Date().toISOString(),
    requestFor(rows, match, current, previous),
  )
  return next.number
}

export function versionsFor(root, page, usage = []) {
  const versions = numbers(root, page).map((n) => read(root, page, n))
  const rows = history(root, page.id)
  for (const [index, v] of versions.entries()) {
    const until = versions[index + 1]?.at
    const during = (r) => r.at >= v.at && (!until || r.at < until)
    const results = rows.filter(
      (r) =>
        r.type === 'verification' &&
        (r.requirementVersion
          ? r.requirementVersion === v.number &&
            r.requirementIdentity === v.identity
          : during(r)),
    )
    const receipts = usage.filter(
      (r) =>
        r.id === page.id &&
        r.applied &&
        during(r) &&
        (!r.brief || r.brief === v.brief),
    )
    const full = receipts.findLast((r) => !r.scope)
    v.implemented =
      !!full ||
      (index === versions.length - 1 &&
        !!page.implemented &&
        !page.verification?.implementedVersion)
    v.build = full?.key || receipts.at(-1)?.key
    const checks = new Map()
    for (const r of results.filter(
      (r) => r.summary.version === results[0].summary.version,
    ))
      for (const i of r.summary.items)
        if (!checks.has(i.id)) checks.set(i.id, i)
    const belongs = (r) =>
      r.requirementVersion
        ? r.requirementVersion === v.number &&
          r.requirementIdentity === v.identity
        : during(r)
    const testResults = new Map()
    for (const row of rows)
      if (
        row.type === 'qa-result' &&
        during(row) &&
        !testResults.has(row.caseKey)
      )
        testResults.set(row.caseKey, row)
    v.tests = rows
      .filter(
        (r) => r.type === 'qa-case' && (belongs(r) || testResults.has(r.key)),
      )
      .map((c) => {
        const outcome = testResults.get(c.key)
        const current =
          outcome &&
          (!results.length || outcome.version === results[0].summary.version)
        return {
          item: c.item,
          itemVersion: outcome?.itemVersion ?? c.itemVersion,
          title: c.title,
          steps: c.steps,
          status: current ? outcome.status : outcome ? 'stale' : 'pending',
          at: outcome?.at || c.at,
        }
      })
    const incomplete = new Set(
      v.tests.filter((c) => c.status !== 'pass').map((c) => c.item),
    )
    const passed = [...checks.values()].filter(
      (i) => i.status === 'pass' && !i.stale && !incomplete.has(i.id),
    ).length
    const total = (items) =>
      items.reduce((sum, i) => sum + 1 + total(i.children), 0)
    v.verification = checks.size
      ? '검증 통과 ' +
        passed +
        '/' +
        total(v.items) +
        ' · 검사 ' +
        checks.size +
        '개'
      : '검증 기록 없음'
    v.runs = results.map((r) => ({
      key: r.key,
      at: r.at,
      version: r.summary.version,
      mode: r.summary.mode,
      items: r.summary.items.map(({ id, text, status, reason }) => ({
        id,
        text,
        status,
        reason,
      })),
    }))
  }
  return versions
}
