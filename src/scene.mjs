import { readFileSync, statSync } from 'node:fs'
import { safe, hash } from './guard.mjs'
import { atomic, loadJSON } from './contract.mjs'
import { discover } from './discover.mjs'
import { matchElement } from './anchor.mjs'

const layoutFile = '.intentframe/qa/map.json'
const readLayout = (root) => {
  const layout = loadJSON(root, layoutFile)
  return {
    positions: Object.assign(Object.create(null), layout?.positions),
    links: Object.assign(Object.create(null), layout?.links),
  }
}
const slot = (id, variant) => hash(JSON.stringify([id, variant]))
const keyOf = (layout) => hash(JSON.stringify(layout))
const valid = (point) =>
  point &&
  [point.x, point.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e6)

// Runs only in the isolated QA browser. Never read form values, query strings or markup.
export function inspectScreen() {
  const elements = []
  for (const node of document.querySelectorAll(
    'h1,h2,h3,button,a[href],input:not([type=hidden]),textarea,select,[role=button],img,video',
  )) {
    const tag = node.tagName.toLowerCase()
    const r = node.getBoundingClientRect(),
      css = getComputedStyle(node)
    const x = Math.max(0, r.left),
      y = Math.max(0, r.top)
    const w = Math.min(innerWidth, r.right) - x,
      h = Math.min(innerHeight, r.bottom) - y
    if (
      w < 6 ||
      h < 6 ||
      css.visibility !== 'visible' ||
      Number(css.opacity) === 0 ||
      node.closest('[aria-hidden=true],[hidden],[contenteditable]')
    )
      continue
    const label = (
      node.getAttribute('aria-label') ||
      node.getAttribute('placeholder') ||
      node.getAttribute('alt') ||
      (/^(?:button|a|h[123])$/.test(tag) ? node.innerText : '') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 96)
    if (
      /https?:\/\/|secret|api[_-]?key|password|token[_=-]|[A-Za-z0-9_-]{32}/i.test(
        label,
      )
    )
      continue
    let path
    if (
      tag === 'a' &&
      node.origin === location.origin &&
      /^\/[\w/-]{0,160}$/.test(node.pathname)
    )
      path = node.pathname
    elements.push({
      tag,
      label,
      path,
      x: x / innerWidth,
      y: y / innerHeight,
      w: w / innerWidth,
      h: h / innerHeight,
    })
    if (elements.length === 100) break
  }
  return elements
}

function identify(elements) {
  const seen = new Map()
  return elements.map((e) => {
    const id = hash(JSON.stringify([e.tag, e.label])).slice(0, 16)
    const count = (seen.get(id) || 0) + 1
    seen.set(id, count)
    return { ...e, key: id + '-' + count }
  })
}

function inferred(root, n) {
  const labels = []
  for (const file of n.fields.owns || []) {
    if (!/\.(?:jsx?|tsx?|html?)$/i.test(file)) continue
    const path = safe(root, file),
      stat = statSync(path, { throwIfNoEntry: false })
    if (stat?.isFile() && stat.size <= 1024 * 1024)
      labels.push(...discover(readFileSync(path, 'utf8'), []))
  }
  if (!labels.length) {
    for (const i of n.verification.items) {
      const m = i.text.match(
        /["“‘']?([\p{L}\d_-]{2,36})["”’']?\s*(버튼|입력란|입력창|링크)/u,
      )
      if (m)
        labels.push({
          label: m[1],
          tag: m[2] === '버튼' ? 'button' : m[2] === '링크' ? 'a' : 'input',
        })
      else if (/→|->/.test(i.text))
        labels.push({
          tag: 'button',
          label: i.text.split(/→|->/)[0].trim().slice(0, 70),
        })
    }
  }
  return [...new Map(labels.map((e) => [e.label, e])).values()].slice(0, 12)
}

export function scene(root, nodes) {
  const layout = readLayout(root)
  const pages = nodes
    .filter((n) => n.qa)
    .map((n) => {
      const captures = (n.variants.length ? n.variants : [n.qa]).map((v, i) => {
        const shot = v.capture
        return {
          variant: n.designs[i] || '',
          record: shot?.record,
          width: shot?.width,
          height: shot?.height,
          elements: shot?.lifecycle?.elements,
        }
      })
      const fallback = captures.some((c) => !c.elements?.length)
        ? inferred(root, n)
        : []
      const views = captures.map((c) => {
        const measured = !!c.elements?.length
        const elements = identify(
          measured
            ? c.elements
            : fallback.map(({ tag, label }) => ({ tag, label })),
        )
        const items = n.verification.items.map((i) => {
          const link = layout.links[slot(i.id, c.variant)]
          const manual = !!link && link.version === i.version
          const key = manual
            ? link.key
            : matchElement(
                i.text,
                elements.filter((e) => e.label),
              )
          return {
            id: i.id,
            version: i.version,
            element: elements.some((e) => e.key === key) ? key : null,
            manual,
            detached: manual && !!key && !elements.some((e) => e.key === key),
            text: i.text,
            source: i.source,
            original: i.original,
            expected: i.expected,
            status: i.status,
            reason: i.reason,
            review: i.review,
            reviewImages: i.reviewImages,
            approved: i.approved,
            confirmed: i.confirmed,
            implementation: i.implementation,
            regression: i.regression,
            stale: i.stale,
          }
        })
        return { ...c, measured, elements, items }
      })
      const pos = layout.positions[n.id]
      return {
        id: n.id,
        path: n.fields.path[0],
        title:
          n.fields.title?.[0] ||
          n.fields.heading?.[0] ||
          n.fields.path[0] ||
          n.id,
        dependencies: n.dependencies,
        views,
        pos: valid(pos) ? pos : null,
        ready: n.qa.checks[1].pass,
        aiReview:
          n.settings?.agent === 'codex' &&
          n.settings.mode === 'auto' &&
          n.settings.reviewer === 'auto' &&
          n.settings.visualTest !== 'off' &&
          n.settings.capture,
      }
    })
  const project = nodes[0]
  const common = nodes
    .filter((n) => n.qa)
    .map((n) =>
      n.verification.items
        .filter((i) => i.origin === 'policy')
        .map((i) => i.text),
    )
  const defaults = (common[0] || []).filter((t) =>
    common.every((a) => a.includes(t)),
  )
  return {
    key: keyOf(layout),
    pages,
    policies: [
      ...(project.fields.policy || []),
      ...(project.fields.requirements || []),
      ...(project.settings.purpose ? [project.settings.purpose] : []),
      ...defaults,
    ],
    name: project.fields.heading?.[0] || '프로젝트',
  }
}

export function updateLayout(root, current, b) {
  const layout = readLayout(root)
  if (keyOf(layout) !== b.key)
    throw Error('다른 창에서 배치가 바뀌었습니다. 새로고침 후 다시 시도하세요.')
  const page = current.scene.pages.find((p) => p.id === b.page)
  if (!page) throw Error('지도에 없는 화면입니다.')
  if (b.op === 'position' && valid(b.point))
    layout.positions[page.id] = { x: b.point.x, y: b.point.y }
  else if (b.op === 'arrange') layout.positions = {}
  else if (b.op === 'link') {
    const view = page.views.find((v) => v.variant === b.variant)
    const item = view?.items.find((i) => i.id === b.item)
    if (!item || item.version !== b.version || view.record !== b.record)
      throw Error('현재 화면과 요구사항을 다시 확인하세요.')
    if (b.element === 'auto') delete layout.links[slot(item.id, view.variant)]
    else if (
      b.element === null ||
      view.elements.some((e) => e.key === b.element)
    )
      layout.links[slot(item.id, view.variant)] = {
        key: b.element,
        version: item.version,
      }
    else throw Error('선택한 요소가 없습니다.')
  } else throw Error('잘못된 배치 정보입니다.')
  atomic(root, layoutFile, layout)
  return scene(root, current.nodes)
}
