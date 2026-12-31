import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { safe, hash } from './guard.mjs'
import { archive, event, history } from './history.mjs'
import { loadJSON, atomic } from './contract.mjs'
import { capture } from './qa.mjs'
import { featureFor } from './feature-state.mjs'
import { walkOutline } from './outline.mjs'
import { reviewSummary } from './review-types.mjs'
import { normalizeLabels } from './facets.mjs'

const file = (id) => '.intentframe/requirements/' + hash(id) + '.labels.json'
const kinds = ['기능', '기획', '디자인']
export function addReviews(root, page, rows) {
  const attributes = loadJSON(root, file(page.id)) || {}
  const nodes = new Map()
  if (page.outline)
    walkOutline(page.outline.items, (i) =>
      nodes.set(page.file + '#' + i.key, i),
    )
  page.lastSources =
    rows.find((r) => r.type === 'start' && r.manifest)?.manifest || []
  for (const item of page.verification.items) {
    if (item.origin !== 'outline') continue
    const node = nodes.get(item.source)
    item.labels = normalizeLabels(attributes[item.id] ?? node?.labels)
    item.refs = node?.refs || []
    const entries = rows.filter((r) => r.item === item.id)
    item.opinions = entries
      .filter((r) => r.type === 'feature-review')
      .slice(0, 60)
      .map((r) => ({
        kind: r.kind,
        note: r.note,
        at: r.at,
        status:
          r.basis === (r.kind === '디자인' ? item.designBasis : item.basis) &&
          r.itemVersion === item.version
            ? r.status
            : 'stale',
      }))
    item.comparisons = entries.filter(
      (r) => r.type === 'comparison' && r.basis === item.designBasis,
    )
    const latest = page.designs.map((name) =>
      item.comparisons.find((r) => r.variant === name),
    )
    const design = item.comparisons.length
      ? {
          status: latest.some((r) => r?.linked && r?.score && !r.score.exact)
            ? 'fail'
            : latest.length && latest.every((r) => r?.score?.exact && r.linked)
              ? 'pass'
              : 'manual',
        }
      : entries.some((r) => r.type === 'comparison')
        ? { status: 'stale' }
        : undefined
    for (const c of item.testRows || []) {
      c.kinds = ['기능']
      if (item.labels.includes('기획') || c.planning === true)
        c.kinds.push('기획')
    }
    item.reviews = reviewSummary(item.testRows || [], item.opinions, design)
    if (
      Object.values(item.reviews).some((r) => r.status === 'changes') ||
      design?.status === 'fail'
    ) {
      item.reviewRequested = true
      item.approved = false
      item.eligible = false
      page.verification.complete = false
      if (page.verification.status === 'pass')
        page.verification.status = 'review'
    }
  }
  page.verification.approved = page.verification.items.filter(
    (i) => i.approved,
  ).length
}

export async function reviewAction(root, current, page, b, check) {
  const item = page.verification.items.find(
    (i) => i.id === b.item && i.origin === 'outline',
  )
  if (!item) throw Error('현재 요구사항을 선택하세요.')
  const base = {
    item: item.id,
    itemVersion: item.version,
    requirementVersion: page.requirementVersion,
    version: page.qa.key,
  }
  if (b.action === 'labels') {
    if (!Array.isArray(b.labels)) throw Error('라벨을 선택하세요.')
    const labels = normalizeLabels(b.labels)
    const path = file(page.id)
    atomic(root, path, { ...(loadJSON(root, path) || {}), [item.id]: labels })
    event(root, page.id, { ...base, type: 'labels', labels })
  } else if (b.action === 'featureReview') {
    if (
      !kinds.includes(b.kind) ||
      !['pass', 'changes', 'manual'].includes(b.status) ||
      !b.note?.trim() ||
      b.note.length > 1000
    )
      throw Error('검수 근거를 1~1,000자로 작성하세요.')
    event(root, page.id, {
      ...base,
      type: 'feature-review',
      by: 'user',
      kind: b.kind,
      note: b.note.trim(),
      status: b.status,
      basis: b.kind === '디자인' ? item.designBasis : item.basis,
      comparison:
        b.kind === '디자인'
          ? item.comparisons.find((c) => c.variant === b.variant)?.key
          : undefined,
    })
  } else {
    if (!page.designs.includes(b.variant) || !page.qa.checks[1].pass)
      throw Error('구현 화면과 시안을 확인하세요.')
    const design = readFileSync(safe(root, b.variant))
    if (design.length > 20 * 1024 * 1024)
      throw Error('이미지는 최대 20MB입니다.')
    const feature = featureFor(
      page,
      item,
      history(root, page.id),
      !page.existing && page.settings.framework === 'vanilla',
    )
    const mime = extname(b.variant)
      .slice(1)
      .toLowerCase()
      .replace(/^jpg$/, 'jpeg')
    const proof = {
      feature,
      compareOnly: true,
      output: page.settings.output,
      policy: { pixels: true },
      density: Number(b.variant.match(/@([234])x[.]\w+$/i)?.[1] || 1),
      url: 'data:image/' + mime + ';base64,' + design.toString('base64'),
    }
    const bytes = await capture(
      root,
      page.settings.framework,
      page.fields.path[0],
      1280,
      800,
      proof,
    )
    if (!check()) throw Error('비교 중 프로젝트가 변경되었습니다.')
    event(root, page.id, {
      ...base,
      type: 'comparison',
      basis: item.designBasis,
      variant: b.variant,
      label: feature?.label || '기본 페이지 · 상태 연결 없음',
      linked: !!feature,
      design: archive(root, page.id, design),
      actual: archive(root, page.id, bytes),
      pair: archive(root, page.id, proof.pair),
      width: proof.width,
      height: proof.height,
      score: proof.score,
    })
  }
}
