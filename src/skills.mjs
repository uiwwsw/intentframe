// Only locally approved, declarative rules can enter a run. No executable
// content, paths to read, selectors, command lines or network targets.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { safe, hash } from './guard.mjs'
import { event } from './history.mjs'
import { validSteps } from './test-runner.mjs'

const ledger = '.intentframe/qa/approved-skills.json'
const digest = (value) => hash(JSON.stringify(value))
function ensure(ok, message = '구현 규칙 형식을 확인하세요.') {
  if (!ok) throw Error(message)
}
function idOf(id) {
  ensure(
    typeof id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(id),
    '규칙 ID는 소문자로 시작하는 영문, 숫자, 하이픈을 사용하세요.',
  )
  return id
}
function line(value, n = 240) {
  ensure(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= n &&
      !/[\x00-\x1f]/.test(value),
    '필수 문구와 입력 길이를 확인하세요.',
  )
  ensure(
    !/(?:\bbearer\s+\S+|\b(?:api[_-]?key|password|access[_-]?token|secret)\s*[:=]\s*\S+|\b(?:sk-|ghp_|github_pat_)[\w-]{12,})/i.test(
      value,
    ),
    '인증 정보를 제거한 뒤 승인하세요.',
  )
  return value.trim()
}
function clean(rule) {
  const { kind } = rule
  ensure(['manual', 'browser', 'contains', 'forbid', 'files'].includes(kind))
  const title = line(rule.title)
  if (kind === 'manual') return { kind, title }
  if (kind === 'browser') {
    ensure(validSteps(rule.steps), '지원되는 브라우저 검사 단계를 입력하세요.')
    for (const step of rule.steps)
      for (const value of step)
        if (typeof value === 'string' && value.trim()) line(value, 1000)
    return { kind, title, steps: rule.steps }
  }
  const value = line(rule.value)
  if (kind === 'files')
    ensure(
      /^[\p{L}\p{N}_.\/-]+$/u.test(value) &&
        !value.startsWith('/') &&
        !value.includes('..'),
      '파일 범위는 프로젝트 상대 경로로 입력하세요.',
    )
  return { kind, title, value }
}
export function validateSkill(data) {
  const id = idOf(data?.id)
  const scope = data.scope
  ensure(['explicit', 'project', 'recommend'].includes(scope))
  const match = scope === 'project' ? '' : line(data.match, 160)
  const framework = data.framework || '*'
  ensure(['*', 'vanilla', 'next', 'react', 'custom'].includes(framework))
  ensure(
    Array.isArray(data.rules) &&
      data.rules.length > 0 &&
      data.rules.length <= 12,
  )
  const rules = data.rules.map(clean)
  ensure(
    new Set(rules.map((r) => r.title)).size === rules.length,
    '검사 이름이 중복됩니다.',
  )
  return {
    id,
    purpose: line(data.purpose),
    source: line(data.source),
    instructions: line(data.instructions, 1000),
    framework,
    scope,
    match,
    rules,
    critical: data.critical === true,
  }
}
function write(root, file, body) {
  const path = safe(root, file),
    tmp = path + '.' + randomUUID()
  writeFileSync(tmp, body, { flag: 'wx', mode: 0o600 })
  renameSync(tmp, path)
}
function read(root, file) {
  const path = safe(root, file)
  ensure(
    statSync(path).isFile() && statSync(path).size <= 1024 * 1024,
    '규칙 파일이 너무 큽니다.',
  )
  return readFileSync(path, 'utf8')
}
function markdown(s) {
  return [
    '# ' + s.purpose,
    '',
    '> Studio에서 승인한 구현 규칙 · v' + s.version,
    '',
    '~~~json',
    JSON.stringify(s, null, 2),
    '~~~',
    '',
  ].join('\n')
}
const dir = (id) => '.intentframe/skills/' + idOf(id)
function snapshot(root, id, version, expected) {
  ensure(Number.isSafeInteger(version) && version > 0)
  const raw = read(root, dir(id) + '/v' + version + '.md')
  const entry = JSON.parse(
    raw.split('\n~~~json\n')[1]?.split('\n~~~\n')[0] || 'null',
  )
  const data = { ...validateSkill(entry), version }
  ensure(
    data.id === id && digest(data) === expected && raw === markdown(data),
    '구현 규칙 파일이 변경됐습니다. 승인한 버전을 복원하세요.',
  )
  return { ...data, digest: expected }
}
export function registry(root) {
  if (!existsSync(safe(root, ledger))) return []
  const refs = JSON.parse(read(root, ledger))
  ensure(
    Array.isArray(refs) &&
      refs.length <= 60 &&
      new Set(refs.map((r) => r.id)).size === refs.length,
    '중복된 규칙 ID 또는 등록 한도 초과',
  )
  return refs.map(({ id, version, digest: expected, disabled }) => {
    if (disabled)
      return { id: idOf(id), version, digest: expected, disabled: true }
    const entry = snapshot(root, id, version, expected)
    const { digest: _, ...saved } = entry
    ensure(
      read(root, dir(id) + '/skill.md') === markdown(saved),
      '승인된 규칙과 skill.md가 다릅니다. ' + id,
    )
    return entry
  })
}
export function choose(skills, framework, item) {
  const priority = ['explicit', 'project', 'recommend']
  const selected = skills
    .filter(
      (s) =>
        !s.disabled &&
        (s.framework === '*' || s.framework === framework) &&
        (s.scope === 'project' ||
          (s.scope === 'explicit'
            ? item.id === s.match
            : item.text.includes(s.match))),
    )
    .sort((a, b) => priority.indexOf(a.scope) - priority.indexOf(b.scope))
  const rules = selected.flatMap((s) => s.rules)
  for (const r of rules)
    if (r.kind === 'contains')
      ensure(
        !rules.some((o) => o.kind === 'forbid' && r.value.includes(o.value)),
        '필수·금지 규칙 충돌 · ' + r.title,
      )
  const scopes = rules.filter((r) => r.kind === 'files').map((r) => r.value)
  ensure(
    scopes.every((a) =>
      scopes.every((b) => a.startsWith(b) || b.startsWith(a)),
    ),
    '파일 변경 범위가 충돌합니다.',
  )
  return selected
}
export function approveSkill(root, request, page, framework) {
  ensure(request.approve === true, '규칙 승인이 필요합니다.')
  for (const path of ['.intentframe/qa', '.intentframe/skills'])
    mkdirSync(safe(root, path), { recursive: true })
  const lock = safe(root, '.intentframe/qa/skill-write.lock')
  writeFileSync(lock, '', { flag: 'wx' })
  try {
    const skills = registry(root)
    const id = idOf(request.skill?.id)
    const old = skills.find((s) => s.id === id)
    ensure(
      request.previous === (old?.version || 0),
      '규칙 버전이 변경되었습니다. 다시 확인하세요.',
    )
    let next
    if (request.disable === true) {
      ensure(old && !old.disabled)
      next = { ...old, disabled: true }
    } else {
      const data = {
        ...validateSkill(request.skill),
        version: (old?.version || 0) + 1,
      }
      next = { ...data, digest: digest(data) }
      ensure(
        data.framework === '*' || data.framework === framework,
        '프로젝트 프레임워크와 일치하지 않습니다.',
      )
      if (data.scope === 'explicit')
        ensure(
          page.verification.items.some((i) => i.id === data.match && !i.skill),
          '적용할 요구사항을 선택하세요.',
        )
    }
    const all = [...skills.filter((s) => s.id !== id), next]
    ensure(all.length <= 60)
    for (const item of page.verification.items.filter((i) => !i.skill))
      choose(all, framework, item)
    if (!next.disabled) {
      const { digest: _, ...data } = next
      mkdirSync(safe(root, dir(id)), { recursive: true })
      const file = dir(id) + '/v' + next.version + '.md'
      const body = markdown(data)
      if (existsSync(safe(root, file)))
        ensure(read(root, file) === body, '같은 버전의 다른 규칙이 있습니다.')
      else writeFileSync(safe(root, file), body, { flag: 'wx', mode: 0o600 })
      write(root, dir(id) + '/skill.md', body)
    }
    write(
      root,
      ledger,
      JSON.stringify(
        all.map(({ id, version, digest, disabled }) => ({
          id,
          version,
          digest,
          disabled,
        })),
      ),
    )
    event(root, page.id, {
      type: 'skill-approval',
      skillId: id,
      skillVersion: next.version,
      skillDigest: next.digest,
      disabled: !!next.disabled,
      approvedBy: 'user',
    })
    return next
  } finally {
    unlinkSync(lock)
  }
}

// Rule items never inherit functional passes. Tests are frozen independently
// for every binding so evidence cannot migrate between pages or versions.
export function bindRules(items, skills, framework) {
  const checks = []
  for (const item of items) {
    if (['policy', 'missingDesign', 'design', 'delivery'].includes(item.origin))
      continue
    for (const skill of choose(skills, framework, item)) {
      const key = hash(JSON.stringify([item.id, skill.id])).slice(0, 18)
      checks.push({
        id: 'RULE-' + key,
        origin: 'skill',
        source: 'skill:' + skill.id,
        skill,
        requirementId: item.id,
        requirementVersion: item.version,
        version: skill.version,
        group: '구현 규칙 · ' + item.text,
        text: skill.purpose + ' · v' + skill.version,
        expected: skill.instructions,
      })
    }
  }
  ensure(
    checks.length <= 120,
    '적용 범위를 줄여 주세요. 한 페이지에 규칙 연결은 120개까지 가능합니다.',
  )
  return checks
}
export function enforceScope(items, changed) {
  for (const item of items || [])
    for (const rule of item.skill?.rules || []) {
      if (
        rule.kind === 'files' &&
        changed.some((f) => !f.startsWith(rule.value))
      )
        throw Error('허용된 변경 범위를 벗어났습니다. ' + rule.title)
    }
}
export function sourceChecks(root, page, items, changed) {
  if (!items.some((i) => i.skill)) return []
  const sources = page.fields.owns.map((file) =>
    readFileSync(safe(root, file), 'utf8'),
  )
  return items.flatMap(({ skill, id }) =>
    (skill?.rules || [])
      .filter((r) => r.kind !== 'browser')
      .map((rule) => {
        const { kind, title, value } = rule
        if (kind === 'manual' || (kind === 'files' && !changed))
          return { id, title, status: 'review', reason: '직접 확인 필요' }
        const pass =
          kind === 'files'
            ? changed.every((f) => f.startsWith(value))
            : kind === 'contains'
              ? sources.some((text) => text.includes(value))
              : !sources.some((text) => text.includes(value))
        return {
          id,
          title,
          status: pass ? 'pass' : 'fail',
          reason: pass ? '명시한 소스 조건 충족' : '소스 조건 위반',
        }
      }),
  )
}
const safeText = (v) =>
  typeof v === 'string'
    ? v
        .replace(
          /(?:bearer\s+|(?:token|api[_-]?key|password|secret)\s*[:=]\s*|sk-)\S+/gi,
          '[비공개]',
        )
        .slice(0, 600)
    : ''
export function proposals(rows) {
  if (!Array.isArray(rows)) return []
  return rows.slice(0, 120).map((r) => ({
    id: safeText(r?.id),
    decision: safeText(r?.decision),
    rationale: safeText(r?.rationale),
    alternatives: Array.isArray(r?.alternatives)
      ? r.alternatives.slice(0, 5).map(safeText)
      : [],
  }))
}
export function decisions(rows) {
  const rowsByRun = new Map(
    rows
      .filter((r) => r.type === 'execution' && r.receipt?.runId)
      .map((r) => [r.receipt.runId, r]),
  )
  const results = new Map(
    rows
      .filter((r) => r.type === 'verification' && r.summary?.runId)
      .map((r) => [r.summary.runId, r]),
  )
  return rows.flatMap((start) =>
    (start.type === 'skill-run' ? start.bindings : []).map((binding) => {
      const log = rowsByRun.get(start.key)
      const rec = log?.receipt
      const tested = results.get(start.key)
      const check = tested?.summary.items.find((i) => i.id === binding.id)
      const claim = rec?.decisions?.find((d) => d.id === binding.id)
      const skill = binding.skill
      return {
        requirementId: binding.requirementId,
        requirementVersion: binding.requirementVersion,
        at: start.at,
        runId: start.key,
        cycle: start.cycle,
        skillId: skill.id,
        skillVersion: skill.version,
        skillDigest: skill.digest,
        constraints: skill.rules,
        selection: skill.scope,
        match: skill.match,
        changedFiles: rec?.changedFiles || [],
        decision: claim?.decision || '결정 설명 없음',
        alternatives: claim?.alternatives || [],
        rationale: claim?.rationale || '',
        decisionSource: claim ? 'agent' : 'unknown',
        approval: 'user',
        evidenceIds: tested
          ? [
              tested.key,
              ...(tested.firstRecords || []),
              ...(tested.records || []),
            ].filter(Boolean)
          : [],
        outcome: check?.status || 'unverified',
        reason: check?.reason || rec?.failure || '검증 근거 없음',
      }
    }),
  )
}
