import { registry as skillRegistry, bindRules } from './skills.mjs'
import { projectInputs } from './config.mjs'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  statSync,
} from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { safe, hash } from './guard.mjs'
import { validSteps } from './test-runner.mjs'

export const fileFor = (id, kind) =>
  '.intentframe/' + kind + '/' + hash(id) + '.json'

export function atomic(root, file, value) {
  const path = safe(root, file)
  mkdirSync(dirname(path), { recursive: true })
  const tmp = path + '.' + randomUUID()
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  })
  renameSync(tmp, path)
}
export function loadJSON(root, file) {
  const path = safe(root, file)
  if (!existsSync(path)) return
  if (statSync(path).size > 4 * 1024 * 1024) throw Error('검증 파일 용량 초과')
  return JSON.parse(readFileSync(path, 'utf8'))
}

// Generated programs are shareable data, never provider-selected source code.
export function readContract(root, id) {
  const plan = loadJSON(root, fileFor(id, 'requirements'))
  const suite = loadJSON(root, fileFor(id, 'tests'))
  if (!plan && !suite) return
  if (
    plan?.schema !== 1 ||
    plan.page !== id ||
    !Array.isArray(plan.items) ||
    !suite ||
    plan.digest !== hash(JSON.stringify(suite)) ||
    suite.page !== id ||
    suite.key !== plan.key ||
    !Array.isArray(suite.tests) ||
    suite.tests.some((t) => !validSteps(t.steps))
  )
    throw Error(
      '검증 기준 또는 테스트 파일이 변경됐습니다. 두 파일을 함께 확인하세요.',
    )
  return { ...plan, tests: suite.tests }
}
export function freeze(root, id, key, items, tests, goal) {
  const suite = { page: id, key, tests }
  const plan = {
    schema: 1,
    page: id,
    key,
    items,
    goal,
    digest: hash(JSON.stringify(suite)),
  }
  if (
    [plan, suite].some(
      (x) => Buffer.byteLength(JSON.stringify(x, null, 2)) >= 4 * 1024 * 1024,
    )
  )
    throw Error('검증 범위를 페이지별로 나눠 주세요.')
  atomic(root, fileFor(id, 'tests'), suite)
  atomic(root, fileFor(id, 'requirements'), plan)
  return { ...plan, tests }
}

import { walkOutline } from './outline.mjs'
import { readGroups, sourcesFor } from './breakdown.mjs'
import { applyIntake, draftsFor } from './intake.mjs'
import { reconcile } from './identity.mjs'
import { event } from './history.mjs'
import { collectRequirements } from './requirements.mjs'
import { explicitSteps, planInstruction } from './test-generator.mjs'

export function contractInput(root, project, node, remember = false, archive) {
  const registry = fileFor(node.id, 'requirements').replace(
    '.json',
    '.index.json',
  )
  const prior =
    archive ??
    loadJSON(root, registry) ??
    loadJSON(root, fileFor(node.id, 'requirements'))
  const before = prior?.items || []
  const raw = collectRequirements(root, project, node, archive?.plan)
  const definitions = applyIntake(node.text, raw)
  const sources = sourcesFor(definitions, node.settings?.agent)
  const parents = new Map(
    definitions.filter((i) => i.use !== 'reference').map((i) => [i.id, i]),
  )
  for (const group of readGroups(node.text)) {
    const parent = parents.get(group.source)
    if (!parent) continue
    for (const item of group.items) {
      const source = parent.source + ' · ' + group.source
      definitions.push({
        id:
          'REQ-' +
          hash(JSON.stringify([node.id, source, item.statement])).slice(0, 12),
        source,
        text: item.statement,
        expected: item.expected,
        origin: 'detail',
        group: group.title,
        parent: group.source,
      })
    }
  }
  if (node.outline) {
    for (const i of definitions) {
      if (
        ['user', 'plan', 'image'].includes(i.origin) &&
        node.outline.sources.includes(i.id)
      )
        i.use = 'reference'
    }
    walkOutline(node.outline.items, (item, parents) => {
      definitions.push({
        id: 'REQ-' + hash(node.id + item.key).slice(0, 12),
        source: node.file + '#' + item.key,
        origin: 'outline',
        text: item.statement,
        expected: item.expected,
        group: [node.outline.title, ...parents].join(' › '),
      })
    })
  }
  const all = reconcile(before, definitions)
  const items = all.filter((i) => i.use !== 'reference')
  if (remember && JSON.stringify(all) !== JSON.stringify(before)) {
    const changes = []
    for (const item of all) {
      const old = before.find((i) => i.id === item.id)
      if (!old || old.version !== item.version)
        changes.push({ ...item, previous: old?.text })
    }
    for (const old of before)
      if (!all.some((i) => i.id === old.id))
        changes.push({ ...old, removed: true })
    if (changes.length)
      event(root, node.id, {
        type: 'requirements',
        changes,
        version: node.qa?.key,
      })
    atomic(root, registry, { page: node.id, items: all })
  }
  const bindings = bindRules(
    items,
    skillRegistry(root),
    node.settings.framework,
  )
  items.push(...bindings)
  const key = hash(
    JSON.stringify([
      items,
      { ...node.settings, agent: undefined, model: undefined },
      project.text === undefined
        ? project.rev
        : hash(projectInputs(project.text)),
      node.rev,
      ...node.resources.map((r) => r.file || r.url),
    ]),
  )
  return { items, key, sources, drafts: draftsFor(raw, all) }
}

export async function prepareContract(
  root,
  project,
  node,
  ask,
  localOnly = false,
) {
  const { items, key } = contractInput(root, project, node)
  const previous = readContract(root, node.id)
  const same = previous?.key === key
  const tests = []
  const settings = node.settings
  const goal = hash(
    JSON.stringify([settings.output || 'web', settings.purpose || '']),
  )
  const todo = []
  const auto =
    settings.mode === 'auto' &&
    settings.generateTests &&
    settings.functionalTest &&
    settings.requirementsMode === 'auto'
  const eligible = (i) =>
    !i.skill &&
    !i.manual &&
    !['design', 'policy', 'delivery'].includes(i.origin)
  const incomplete = (i, list) =>
    eligible(i) &&
    (!list.some((t) => t.id === i.id) || i.criteria?.some((c) => c.manual))
  const retry = auto && !localOnly && settings.retry > 0
  if (
    same &&
    (!retry || !previous.items.some((i) => incomplete(i, previous.tests)))
  )
    return previous
  for (const item of items) {
    if (item.skill) {
      for (const rule of item.skill.rules)
        if (rule.kind === 'browser')
          tests.push({ id: item.id, title: rule.title, steps: rule.steps })
      continue
    }
    const direct = explicitSteps(item.expected || item.text)
    if (direct && validSteps(direct)) {
      tests.push({
        id: item.id,
        title: item.expected || item.text,
        steps: direct,
      })
      continue
    }
    if (
      ['design', 'policy', 'delivery'].includes(item.origin) ||
      !auto ||
      item.manual
    )
      continue
    // Preserve checks attached to unchanged, still-active source requirements.
    const prior = previous?.items.find((x) => x.id === item.id)
    if (
      (same || (settings.regressionTest && previous?.goal === goal)) &&
      prior?.text === item.text &&
      prior.expected === item.expected &&
      (prior?.criteria?.length || same)
    ) {
      if (prior.criteria) item.criteria = structuredClone(prior.criteria)
      tests.push(...previous.tests.filter((t) => t.id === item.id))
    } else todo.push(item)
  }
  for (let i = 0; !localOnly && i < todo.length; i += 20) {
    const batch = todo.slice(i, i + 20)
    await generate(batch, false)
  }
  if (retry) {
    const missing = items.filter((i) => incomplete(i, tests))
    for (let i = 0; i < missing.length; i += 20)
      await generate(missing.slice(i, i + 20), true)
  }
  async function generate(batch, repair) {
    const answer = await ask({
      role: 'plan',
      data: batch,
      instruction:
        planInstruction +
        (repair
          ? ' The last plan lacked runnable checks. Return only missing criteria. Preserve each manual title exactly when present. For observable features, supply a runnable user journey ending in a visible result. Never substitute a heading for a behavior. Leave unobservable assertions manual.'
          : ''),
    })
    for (const item of batch) {
      const matches = answer.filter((x) => x?.id === item.id)
      const criteria = matches.length === 1 && matches[0].criteria
      if (!Array.isArray(criteria) || !criteria.length || criteria.length > 12)
        continue
      const pending = item.criteria?.filter((c) => c.manual)
      const proposed = criteria
        .map((c) => {
          const title =
            typeof c?.title === 'string' && c.title.trim()
              ? c.title.slice(0, 240)
              : null
          if (
            pending?.length &&
            !pending.some((criterion) => criterion.title === title)
          )
            return null
          if (!title || !validSteps(c.steps))
            return { title: title || '판단 근거 필요', manual: true }
          tests.push({ id: item.id, title, steps: c.steps })
          return { title }
        })
        .filter(Boolean)
      if (!pending?.length) item.criteria = proposed
      else
        item.criteria = item.criteria.map((c) =>
          c.manual
            ? (proposed.find((x) => x.title === c.title && !x.manual) ?? c)
            : c,
        )
    }
  }
  if (tests.length > 120)
    throw Error(
      '페이지당 자동 테스트 120개 한도입니다. 검증 범위를 나눠 주세요.',
    )
  if (localOnly) return { key, items, tests, goal, localOnly: true }
  return freeze(root, node.id, key, items, tests, goal)
}
