import { storagePlan } from './storage.mjs'
import { checkAgent } from './local-cli.mjs'
import { readFileSync } from 'node:fs'
import { targets } from './targets.mjs'
import { document } from './spec.mjs'
import { safe } from './guard.mjs'

const choice =
  (...values) =>
  (value) =>
    values.includes(value) ? value : undefined
const flag = (v) => (v === 'true' ? true : v === 'false' ? false : undefined)
const integer = (min, max) => (v) =>
  /^(0|[1-9]\d*)$/.test(v) && +v >= min && +v <= max ? +v : undefined
const money = (v) =>
  /^\$\d{1,9}(\.\d{1,2})?$/.test(v) ? Number(v.slice(1)) : undefined
const name = (v) =>
  /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(v) ? v : undefined
const limits = [
  'modifyOtherPages',
  'modifySharedCode',
  'installPackages',
  'deleteFiles',
  'externalNetwork',
]
const permissions = ['deny', 'ask', 'allow']
const page = {
  loading: choice('auto', 'skeleton', 'spinner', 'previous'),
  retry: integer(0, 10),
  cliTimeoutMinutes: integer(0, 10080),
  model: name,
  reasoning: choice('minimal', 'low', 'medium', 'high', 'xhigh'),
  strategy: choice('economy', 'balanced', 'quality', 'custom'),
  budget: money,
  tokens: integer(1, 1e9),
  responsive: flag,
  darkMode: flag,
  seo: flag,
  mode: choice('auto', 'manual'),
  reviewer: choice('auto', 'off'),
  requirementsMode: choice('auto', 'manual'),
  functionalTest: flag,
  lifecycleTest: flag,
  regressionTest: flag,
  autoRepair: flag,
  capture: flag,
  captureInteractions: flag,
  stopOnNoImprovement: flag,
  generateTests: flag,
  visualTest: choice('auto', 'off'),
  pixelPerfect: flag,
  monkeyTest: flag,
  monkeyCount: integer(1, 500),
  maxRepairAttempts: integer(0, 5),
  ...Object.fromEntries(limits.map((k) => [k, choice(...permissions)])),
}
const project = {
  agent: name,
  database: choice('auto', 'sqlite', 'indexeddb', 'none'),
  infrastructure: choice('auto', 'local', 'static'),
  ...page,
  output: choice(...Object.keys(targets)),
  purpose: (v) => (v.length <= 240 && !/[\x00-\x1f]/.test(v) ? v : undefined),
  framework: choice('vanilla', 'next', 'react', 'custom'),
  language: choice('javascript', 'typescript'),
  styling: name,
  locale: name,
  dailyBudget: money,
  tokensPerPage: integer(1, 1e9),
  budgetPerPage: money,
  port: integer(0, 65535),
  studioPort: integer(0, 65535),

  ...Object.fromEntries(
    ['reuseExistingCode', 'preferMinimalChanges'].map((k) => [k, flag]),
  ),
  ...Object.fromEntries(
    ['dev', 'verify', 'build'].map((k) => [
      k,
      (v) => {
        try {
          const args = JSON.parse(v)
          if (
            Array.isArray(args) &&
            args.length &&
            args.every((a) => typeof a === 'string' && !a.includes('\0')) &&
            args[0]
          )
            return args
        } catch {}
      },
    ]),
  ),
}
const repeated = [
  'design',
  'plan',
  'api',
  'reference',
  'policy',
  'acceptance',
  'scenario',
  'dependencies',
  'requirements',
]
const fields = [
  'title',
  'description',
  'path',
  'visibility',
  'robots',
  'access',
]
export const defaults = {
  loading: 'auto',
  framework: 'vanilla',
  output: 'web',
  agent: 'codex',
  database: 'auto',
  infrastructure: 'auto',
  model: 'default',
  reasoning: 'medium',
  strategy: 'balanced',
  retry: 2,
  cliTimeoutMinutes: 0,
  mode: 'auto',
  reviewer: 'auto',
  requirementsMode: 'auto',
  functionalTest: true,
  lifecycleTest: true,
  regressionTest: true,
  autoRepair: true,
  capture: true,
  captureInteractions: true,
  stopOnNoImprovement: true,
  generateTests: true,
  visualTest: 'auto',
  pixelPerfect: false,
  monkeyTest: false,
  monkeyCount: 50,
  maxRepairAttempts: 3,
  ...Object.fromEntries(limits.map((k) => [k, 'ask'])),
}

// Also serialized into Studio so the file editor and the settings parser
// agree on exactly which lines are prose.
export function projectSection(text) {
  let start = -1,
    fence = ''
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '')
    const mark = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    if (fence) {
      if (mark && mark[1].startsWith(fence) && !mark[2].trim()) fence = ''
      continue
    }
    if (mark) {
      fence = mark[1]
      continue
    }
    if (start < 0) {
      if (/^## 프로젝트 설명[ \t]*\r?$/.test(line)) start = i
    } else if (/^## IntentFrame[ \t]*\r?$/.test(line)) {
      return { start, end: i }
    }
  }
  return start < 0 ? null : { start, end: -1 }
}

export function projectTemplate(title, settingsText) {
  return (
    '# ' + title + '\n\n## 프로젝트 설명\n\n## IntentFrame\n\n' + settingsText
  )
}

function projectConfigText(text) {
  const section = projectSection(text)
  if (!section) return text
  const lines = text.split('\n')
  lines.fill('', section.start, section.end < 0 ? lines.length : section.end)
  return lines.join('\n')
}

export function readDocument(text, file, base) {
  const { fields: data, entries } = document(
    base ? text : projectConfigText(text),
  )
  const schema = base ? page : project
  const errors = [],
    own = Object.create(null),
    seen = new Set()
  for (const { key, value, line } of entries) {
    const error = (msg) =>
      errors.push(file + ':' + line + ' ' + key + ' ' + msg)
    if (!value) {
      error('Missing value')
      continue
    }
    if (key === 'scenario') {
      const pieces = value.split('→')
      if (
        !base ||
        pieces.length < 2 ||
        pieces.length > 3 ||
        pieces.some((s) => !s.trim()) ||
        (data.scenario?.length ?? 0) >= 10
      ) {
        error(
          'Use a page scenario: button → visible text → optional return text (up to ten)',
        )
        continue
      }
    }
    if (!repeated.includes(key) && seen.has(key)) {
      error('Conflict: duplicate setting')
      continue
    }
    seen.add(key)
    if (repeated.includes(key) || (base && fields.includes(key))) {
      const dest = { reference: 'references', access: 'visibility' }[key] ?? key
      ;(data[dest] ??= []).push(value)
    } else if (Object.hasOwn(schema, key)) {
      const result = schema[key](value)
      if (result === undefined) error('invalid value')
      else own[key] = result
    } else
      error(
        base && Object.hasOwn(project, key)
          ? 'project only'
          : 'unknown setting',
      )
  }
  const settings = { ...(base ?? defaults), ...own }
  if (!base) {
    try {
      storagePlan(settings)
    } catch (e) {
      errors.push(file + ' ' + e.message)
    }
    settings.language ??= ['react', 'next'].includes(settings.framework)
      ? 'typescript'
      : 'javascript'
    if (
      settings.framework !== 'custom' &&
      settings.language !==
        (settings.framework === 'vanilla' ? 'javascript' : 'typescript')
    )
      errors.push(file + ' language conflicts with framework')
    if (
      settings.framework !== 'custom' &&
      ['dev', 'verify', 'build'].some((k) => Object.hasOwn(own, k))
    )
      errors.push(file + ' command arrays require framework = custom')
    if (settings.budgetPerPage > settings.budget)
      errors.push(file + ' budgetPerPage exceeds budget')
  } else {
    settings.projectBudget = base.budget
    for (const key of limits)
      if (permissions.indexOf(settings[key]) > permissions.indexOf(base[key]))
        errors.push(file + ' ' + key + ' cannot loosen project permission')
    for (const [key, keys] of [
      ['tokens', ['tokensPerPage', 'tokens']],
      ['budget', ['budgetPerPage', 'budget', 'dailyBudget']],
    ]) {
      const cap = Math.min(...keys.map((k) => base[k] ?? Infinity))
      if (own[key] > cap)
        errors.push(file + ' ' + key + ' exceeds project limit')
      if (Number.isFinite(cap))
        settings[key] = Math.min(own[key] ?? Infinity, cap)
    }
  }
  return { fields: data, settings, own, errors, entries }
}
export function loadProject(root) {
  const file = 'intent.md'
  const doc = readDocument(readFileSync(safe(root, file), 'utf8'), file)
  const { framework: adapter, port } = doc.settings
  const next = adapter === 'next'
  const commands =
    adapter === 'custom'
      ? doc.own
      : adapter === 'vanilla'
        ? {}
        : {
            dev: next
              ? ['next', 'dev', '--hostname', '127.0.0.1']
              : ['vite', '--host', '127.0.0.1'],
            verify: ['tsc', '--noEmit'],
            build: next ? ['next', 'build', '--webpack'] : ['vite', 'build'],
          }
  return { ...doc, adapter, port, ...commands }
}

// Patch a single scalar while preserving prose, delimiters, ordering and line endings.
export function patch(text, key, value, projectFile = true) {
  if (!Object.hasOwn(project, key) && !fields.includes(key))
    throw Error('Unknown scalar')
  if (typeof value !== 'string' || /[\r\n]/.test(value) || !value.trim())
    throw Error('Invalid value')
  const hits = document(
    projectFile ? projectConfigText(text) : text,
  ).entries.filter((e) => e.key === key)
  if (hits.length > 1) throw Error('Duplicate setting')
  const lines = text.split('\n')
  if (!hits.length) {
    const nl = text.includes('\r\n') ? '\r\n' : '\n'
    if (projectFile && projectSection(text)?.end === -1)
      text += nl + '## IntentFrame' + nl
    return text + (text.endsWith('\n') ? '' : nl) + key + ' = ' + value + nl
  }
  const i = hits[0].line - 1
  const prefix = lines[i].match(/^[^=]*=[ \t]*/)[0]
  const suffix = lines[i].slice(prefix.length).match(/[ \t]*\r?$/)[0]
  lines[i] = prefix + value + suffix
  return lines.join('\n')
}

export function setGoal(
  text,
  { output = 'web', purpose = '', agent, database, infrastructure } = {},
) {
  if (typeof output !== 'string' || !Object.hasOwn(targets, output))
    throw Error('결과물 유형을 확인하세요.')
  if (typeof purpose !== 'string' || !project.purpose(purpose || ' '))
    throw Error('목적은 한 줄, 240자 이내로 작성하세요.')
  let updated = patch(text, 'output', output)
  const rows = document(projectConfigText(updated)).entries.filter(
    (e) => e.key === 'purpose',
  )
  if (rows.length > 1) throw Error('purpose 설정이 중복됐습니다.')
  if (purpose.trim()) updated = patch(updated, 'purpose', purpose.trim())
  else if (rows.length)
    updated = updated
      .split('\n')
      .filter((_, i) => i !== rows[0].line - 1)
      .join('\n')
  for (const [key, value] of Object.entries({ database, infrastructure })) {
    if (value === undefined) continue
    if (!project[key](value)) throw Error('지원하지 않는 설정입니다. ' + key)
    updated = patch(updated, key, value)
  }
  if (agent !== undefined) updated = setAgent(updated, agent)
  const doc = readDocument(updated, 'intent.md')
  if (doc.errors.length) throw Error(doc.errors.join('\n'))
  if (
    doc.settings.output !== output ||
    doc.settings.purpose !== (purpose.trim() || undefined)
  )
    throw Error('프로젝트 설정의 Markdown 구분자를 확인하세요.')
  return updated
}

export function setAgent(text, agent) {
  const current = readDocument(text, 'intent.md')
  let next = patch(text, 'agent', checkAgent(agent))
  if (current.settings.agent !== agent && current.own.model)
    next = patch(next, 'model', 'default')
  return next
}

// Changing the local runner alone must not turn a finished page back into a new task.
export function projectInputs(text) {
  const lines = text.split('\n')
  for (const { key, line } of document(projectConfigText(text)).entries) {
    if (key === 'agent')
      lines[line - 1] =
        'agent = codex' + (lines[line - 1].endsWith('\r') ? '\r' : '')
    if (key === 'model') lines[line - 1] = undefined
  }
  return lines.filter((l) => l !== undefined).join('\n')
}
