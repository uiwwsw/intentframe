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
  walkOutline,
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
  const singlePage = n.existing || n.settings.framework === 'custom'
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

// Only an attachment point is accepted from the planner. Existing nodes
// are always cloned from the saved outline, never taken from model output.
export function appendBranches(items, additions, proposals) {
  const roots = structuredClone(items)
  const byKey = new Map()
  walkOutline(roots, (item, parents) =>
    byKey.set(item.key, { item, depth: parents.length + 1 }),
  )
  let inserted = 0
  for (const [i, addition] of additions.entries()) {
    const target = byKey.get(proposals[i]?.parentKey)
    let height = 1
    walkOutline([addition], (_, parents) => {
      height = Math.max(height, parents.length + 1)
    })
    const list =
      target && target.depth + height <= 5 ? target.item.children : roots
    if (list.some((node) => node.statement === addition.statement)) continue
    list.push(addition)
    inserted++
  }
  if (!inserted)
    throw Error('추가할 조건이 없습니다. 기존 요구사항을 확인하세요.')
  return roots
}

function additionsSince(page, previous) {
  const known = keysFor(previous)
  const added = []
  function visit(nodes) {
    for (const node of nodes) {
      if (known.has(node.key)) visit(node.children)
      else added.push(node)
    }
  }
  visit(page.items)
  return added
}

export async function planOutline(root, current, n, b, followup) {
  if (b.execute !== true) throw Error('AI 실행 동의가 필요합니다.')
  const split = b.action === 'splitBranch'
  const { anchor, occupied, singlePage } = context(current, n)
  const sources = (followup?.sources ?? n.sources).filter(
    (i) => !n.outline?.sources.includes(i.id),
  )
  if (!split && !sources.length && !n.outline)
    throw Error(
      n.resources?.length
        ? '이 CLI에서 열 수 있는 본문이 없습니다. 링크는 원본 파일로, 지원하지 않는 첨부는 텍스트나 이미지로 바꿔 주세요.'
        : '요구사항을 입력하거나 읽을 수 있는 문서 또는 이미지를 첨부하세요.',
    )
  const data = {
    anchor,
    occupied,
    singlePage,
    sources,
  }
  if (followup && !sources.length)
    throw Error(
      '구체화할 새 문장이나 지원되는 자료가 없습니다. 요청 내용을 확인하세요.',
    )
  if (!split && n.outline) {
    if (!sources.length)
      throw Error(
        '새 요청을 추가하거나 기존 트리에서 수정할 항목을 선택하세요.',
      )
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
  const task = {
    role: 'plan',
    purpose: 'outline',
    data: [data],
    instruction: split
      ? splitPrompt
      : planPrompt +
        (n.outline || followup
          ? ' Only return additions grounded in verification[0].sources. For each top-level addition that belongs under an existing requirement, include parentKey equal to its existing key. Omit parentKey for independent additions. Never edit, move or repeat existing items.'
          : ''),
  }
  const ask = (instruction) =>
    execute(root, n.id, current.revision, undefined, { ...task, instruction })
  let result = await ask(task.instruction)
  if (result.problem) throw Error(result.problem)
  // One atomic correction may legitimately be one check. A list of independent
  // requests should not disappear into a single restatement of the brief.
  const lines = sources.filter((s) => s.origin === 'user').map((s) => s.text)
  const multiple =
    lines.length > 1 ||
    lines.some(
      (line) =>
        !/https?:\/\//.test(line) &&
        /[,，]\s+|\s+(?:그리고|및|and)\s+|(?:웹|앱|사이트|서비스)(?:를|을)?\s*(?:만들|개발|구현)/i.test(
          line,
        ),
    )
  const collapsed = (items) =>
    items?.length === 1 &&
    items[0]?.items?.length === 1 &&
    !items[0].items[0]?.children?.length
  if (!split && multiple && collapsed(result.items) && n.settings.retry > 0) {
    const revised = await ask(
      task.instruction +
        ' The last response collapsed the whole request into a single check. Separate independently verifiable functions into named child checks. If there is only one atomic action, keep it as one.',
    )
    if (revised.problem) throw Error(revised.problem)
    result = revised
  }
  const available = new Map(
    (result.manifest || [])
      .filter((r) => !['link-only', 'reference'].includes(r.status))
      .map((r) => [r.id, r]),
  )
  function attach(items) {
    for (const item of items || []) {
      const refs = []
      for (const ref of Array.isArray(item?.refs) ? item.refs : []) {
        const source = available.get(ref?.id)
        if (!source) continue
        const location =
          typeof ref.location === 'string' ? ref.location.trim() : ''
        if (
          source.locations &&
          location &&
          !source.locations.includes(location)
        )
          continue
        refs.push({
          id: source.id,
          name: source.name,
          digest: source.digest,
          location,
        })
      }
      if (item && typeof item === 'object') item.refs = refs
      if (Array.isArray(item?.children)) attach(item.children)
    }
  }
  if (split) attach(result.items)
  else for (const page of result.items || []) attach(page.items)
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
            labels: i?.labels,
            refs: i?.refs,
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
  if (n.outline) {
    const primary = pages.find((page) => page.path === anchor)
    primary.title = n.outline.title
    primary.items = appendBranches(
      n.outline.items,
      primary.items,
      result.items[pages.indexOf(primary)].items,
    )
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
  const manual =
    !proposal && !n.outline && b.manual === true && b.pages?.length === 1
  if (!b.key || b.key !== (manual ? n.rev : proposal?.key || n.outline?.plan))
    throw Error('구성안이 변경됐습니다. 다시 열어 주세요.')
  const pages = validate(current, n, b.pages, true)
  const anchor = n.fields.path[0]
  if (proposal && b.execute === true) {
    const old = keysFor(n.outline),
      seen = new Set()
    for (const p of pages) walkOutline(p.items, (i) => seen.add(i.key))
    if ([...old].some((key) => !seen.has(key)))
      throw Error(
        '기존 요청을 지울 수 없습니다. 해당 항목에서 따로 수정하세요.',
      )
    if (seen.size === old.size) throw Error('구현할 항목을 선택하세요.')
  }
  const plan = manual ? randomUUID() : n.outline?.plan || proposal.key
  const sources = manual
    ? n.sources
        .filter((s) => s.origin === 'user' && s.text.length <= 500)
        .slice(0, 100)
        .map((s) => s.id)
    : proposal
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
      implementedVersion:
        t.primary && n.outline && !proposal && n.implemented
          ? n.verification.implementedVersion || n.qa.key
          : undefined,
      retained:
        t.primary && n.outline && !proposal
          ? n.verification.items
              .filter((i) => !i.stale && i.basis)
              .map(({ id, basis, resultKey, decisionKey }) => ({
                id,
                basis,
                resultKey,
                decisionKey,
              }))
          : undefined,
      addedItems: followup
        ? additionsSince(
            pages.find(
              (p) =>
                p.path === (t.primary ? anchor : t.id.slice('routes'.length)),
            ),
            t.primary ? n.outline : undefined,
          )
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
