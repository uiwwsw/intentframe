import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  linkSync,
} from 'node:fs'
import { safe, hash, appDir, expected } from './guard.mjs'
import { event, brief } from './history.mjs'
import {
  normalizePages,
  keysFor,
  withOutline,
  readOutline,
  planPrompt,
  splitPrompt,
} from './outline.mjs'
import { execute } from './flow.mjs'

function context(current, n) {
  const anchor = n.fields.path[0]
  const occupied = current.nodes
    .filter((p) => p.qa && p.id !== n.id)
    .map((p) => p.fields.path[0])
  const singlePage =
    n.existing || n.settings.framework === 'custom' || !!n.outline
  return { anchor, occupied, singlePage }
}
function validate(current, n, pages, save = false) {
  const { anchor, occupied, singlePage } = context(current, n)
  if (singlePage && pages?.length !== 1)
    throw Error(
      '이 프로젝트에서는 현재 페이지의 요구사항만 구성할 수 있습니다.',
    )
  return normalizePages(
    pages,
    anchor,
    occupied,
    save ? keysFor(n.outline) : null,
    !!n.outline && save,
  )
}

export async function planOutline(root, current, n, b, followup) {
  if (b.execute !== true) throw Error('AI 실행 동의가 필요합니다.')
  const split = b.action === 'splitBranch'
  const { anchor, occupied, singlePage } = context(current, n)
  const sources = (followup?.sources ?? n.sources).filter(
    (i) => !n.outline?.sources.includes(i.id),
  )
  const data = {
    anchor,
    occupied,
    singlePage: !!followup || singlePage,
    sources,
  }
  if (followup && !sources.length)
    throw Error(
      '구체화할 새 문장이나 지원되는 자료가 없습니다. 원문으로 요청할 수 있습니다.',
    )
  if (!split && n.outline) {
    if (!sources.length)
      throw Error('새 요청을 추가하거나 자동 정리를 끄고 다시 구현하세요.')
    data.existing = n.outline.items
  }
  if (split) {
    const node = b.node
    if (
      !node?.statement?.trim() ||
      node.statement.length > 500 ||
      typeof node.expected !== 'string' ||
      !Array.isArray(node.children)
    )
      throw Error('세분화할 요구사항을 확인하세요.')
    data.selected = {
      statement: node.statement,
      expected: node.expected,
      existing: node.children.map((c) => c.statement),
    }
    data.page = b.page
  }
  const result = await execute(root, n.id, current.revision, undefined, {
    role: 'plan',
    data: [data],
    instruction: split
      ? splitPrompt
      : planPrompt +
        (n.outline || followup
          ? ' Only return additions grounded in verification[0].sources. Existing items are context only. Never replace or repeat them.'
          : ''),
  })
  if (result.problem) throw Error(result.problem)
  const record = {
    revision: current.revision,
    version: n.qa.key,
    ...brief(root, current.nodes[0], n),
  }
  if (split) {
    if (!result.items?.length || result.items.length > 8)
      throw Error('추가할 하위 요구사항을 찾지 못했습니다.')
    const [page] = normalizePages(
      [
        {
          path: anchor,
          title: '세분화',
          items: result.items.map((i) => ({
            statement: i?.statement,
            expected: i?.expected,
          })),
        },
      ],
      anchor,
      [],
    )
    const items = page.items.filter(
      (i) =>
        i.statement !== data.selected.statement &&
        !data.selected.existing.includes(i.statement),
    )
    if (!items.length) throw Error('기존 조건과 중복됩니다.')
    event(root, n.id, {
      ...record,
      type: 'branch',
      parent: data.selected.statement,
      pages: [{ ...page, items }],
    })
    return { items }
  }
  const pages = validate(current, n, result.items)
  if (followup && pages.length !== 1)
    throw Error('수정 요청은 현재 페이지에서만 구체화할 수 있습니다.')
  if (n.outline) {
    const primary = pages[0]
    primary.title = n.outline.title
    const existing = new Set(n.outline.items.map((i) => i.statement))
    const additions = primary.items.filter((i) => !existing.has(i.statement))
    if (!additions.length)
      throw Error('추가할 조건이 없습니다. 기존 요구사항을 확인하세요.')
    primary.items = [...n.outline.items, ...additions]
    validate(current, n, pages, true)
  }
  const { key } = event(root, n.id, {
    ...record,
    type: 'outline-proposal',
    request: followup?.key,
    pages,
  })
  return { pages, key }
}

export function commitOutline(root, current, n, b, followup) {
  const proposal = n.outlineDraft
  if (!b.key || b.key !== (proposal?.key || n.outline?.plan))
    throw Error('구성안이 변경됐습니다. 다시 열어 주세요.')
  const pages = validate(current, n, b.pages, true)
  const anchor = n.fields.path[0]
  const plan = n.outline?.plan || proposal.key
  const sources = proposal
    ? [
        ...new Set([
          ...(n.outline?.sources || []),
          ...(followup?.sources ?? n.sources).map((s) => s.id),
        ]),
      ]
    : n.outline.sources
  const targets = pages.map((p) => {
    const primary = p.path === anchor
    const id = primary ? n.id : 'routes' + p.path
    const file = primary ? n.file : id + '/page.md'
    const dest = safe(root, file)
    if (!primary) {
      if (existsSync(dest) || current.nodes.some((x) => x.id === id))
        throw Error('기존 페이지를 덮어쓸 수 없습니다. ' + file)
      const files = expected(id, n.settings.framework)
      if (
        !files.length ||
        files.some((f) => existsSync(safe(root, appDir + '/' + f)))
      )
        throw Error('기존 구현 파일과 경로가 겹칩니다. ' + p.path)
    }
    const text = withOutline(primary ? n.text : '', {
      ...p,
      plan,
      sources: primary ? sources : [],
    })
    if (!readOutline(text)) throw Error('페이지 구성을 저장할 수 없습니다.')
    return {
      id,
      file,
      dest,
      text,
      primary,
      tmp: dest + '.' + randomUUID() + '.part',
    }
  })
  const original = brief(root, current.nodes[0], n)
  const ready = [],
    created = []
  try {
    for (const t of targets) {
      mkdirSync(dirname(t.dest), { recursive: true })
      writeFileSync(t.tmp, t.text, { flag: 'wx' })
      ready.push(t)
    }
    const main = targets.find((t) => t.primary)
    if (hash(readFileSync(main.dest)) !== n.rev)
      throw Error('원본이 변경됐습니다.')
    event(root, n.id, {
      type: 'original',
      ...original,
      revision: current.revision,
    })
    for (const t of targets.filter((t) => !t.primary)) {
      linkSync(t.tmp, t.dest)
      created.push(t)
    }
    renameSync(main.tmp, main.dest)
  } catch (e) {
    for (const t of created)
      if (readFileSync(t.dest, 'utf8') === t.text) unlinkSync(t.dest)
    throw e
  } finally {
    for (const t of ready) if (existsSync(t.tmp)) unlinkSync(t.tmp)
  }
  for (const t of targets) {
    const node = t.primary ? n : { ...t, resources: [] }
    event(root, t.id, {
      type: 'outline-saved',
      request: followup?.key,
      addedItems: followup
        ? pages[0].items.slice(n.outline?.items.length ?? 0)
        : undefined,
      plan,
      pages: t.primary
        ? pages
        : pages.filter((p) => 'routes' + p.path === t.id),
      ...brief(root, current.nodes[0], node),
      revision: current.revision,
    })
  }
  return targets.map((t) => t.id)
}
