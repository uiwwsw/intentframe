import { readFileSync, statSync } from 'node:fs'
import { hash, safe } from './guard.mjs'
import { history, event } from './history.mjs'
import { discover } from './discover.mjs'
import { gateItem, qaCases } from './qa-tree.mjs'
import { reusablePasses } from './pass-reuse.mjs'
import { verdict } from './verdict.mjs'

export function candidates(root, page, items, rows) {
  const found = []
  const ignored = new Set(
    rows.filter((r) => r.type === 'ignore').map((r) => r.candidate),
  )
  for (const file of page.fields.owns || []) {
    if (!/\.(?:html?|jsx?|tsx?|vue|svelte)$/i.test(file)) continue
    const path = safe(root, file)
    const stat = statSync(path, { throwIfNoEntry: false })
    if (!stat?.isFile() || stat.size > 1024 * 1024) continue
    const source = readFileSync(path, 'utf8')
    for (const entry of discover(
      source,
      items.map((x) => x.text),
    )) {
      const id = hash(JSON.stringify([file, entry.tag, entry.label]))
      if (!ignored.has(id)) found.push({ ...entry, file, id })
    }
  }
  return found
}

import { decisions } from './skills.mjs'
export function timeline(rows, id) {
  const applied = decisions(rows).filter((d) => d.requirementId === id)
  const list = []
  const records = new Map(rows.map((r) => [r.key, r]))
  for (const r of rows) {
    const base = { at: r.at, key: r.key, version: r.version, type: r.type }
    if (r.type === 'skill-run')
      for (const detail of applied.filter((d) => d.runId === r.key))
        list.push({
          ...base,
          ...detail,
          message:
            detail.skillId +
            ' v' +
            detail.skillVersion +
            ' · ' +
            detail.decision +
            ' · ' +
            detail.outcome,
        })
    const change = r.changes?.find?.((c) => c.id === id)
    if (r.type === 'requirements' && change) list.push({ ...base, change })
    if (r.type === 'decision' && r.item === id)
      list.push({ ...base, kind: r.kind, value: r.value, note: r.note })
    if (r.type === 'scope' && r.ids.includes(id))
      list.push({ ...base, mode: r.mode, message: r.message })
    if (r.type !== 'verification') continue
    const item = r.summary.items.find((i) => i.id === id)
    if (!item) continue
    const request = records.get(r.request)
    const shots = (r.records || [])
      .map((k) => records.get(k))
      .filter(Boolean)
      .map(({ actual, variant, design, pair, score }) => ({
        actual,
        variant,
        design,
        pair,
        score,
      }))
    list.push({
      ...base,
      version: r.summary.version,
      cycle: r.summary.cycle,
      item,
      shots,
      message: request?.message,
      request: r.request,
      mode: r.summary.mode,
    })
  }
  return list
}

export function track(
  root,
  page,
  input,
  saved,
  fingerprint,
  policy,
  legacy,
  contract,
) {
  const rows = history(root, page.id)
  const byKey = new Map(rows.map((row) => [row.key, row]))
  const plan = rows.find((r) =>
    ['outline-proposal', 'outline-saved', 'outline-dismiss', 'saved'].includes(
      r.type,
    ),
  )
  if (plan?.type === 'outline-proposal' && plan.version === page.qa.key)
    page.outlineDraft = {
      pages: plan.pages,
      request: plan.request,
      key: plan.key,
      revision: plan.revision,
    }
  const lastAction = rows.find((r) =>
    ['breakdown', 'choices', 'saved'].includes(r.type),
  )
  if (
    lastAction?.type === 'breakdown' &&
    lastAction.spec === input.key &&
    lastAction.version === page.qa.key
  )
    page.proposal = { key: lastAction.key, groups: lastAction.groups }
  const latest = new Map(),
    decisions = new Map(),
    pastPass = new Set(),
    changes = new Map()
  for (const r of rows) {
    if (r.type === 'requirements')
      for (const c of r.changes) if (!changes.has(c.id)) changes.set(c.id, c)
    if (r.type === 'decision' && !decisions.has(r.item))
      decisions.set(r.item, r)
    if (r.type !== 'verification') continue
    for (const i of r.summary.items) {
      if (!latest.has(i.id))
        latest.set(i.id, { item: i, summary: r.summary, key: r.key, run: r })
      else if (
        i.status === 'pass' &&
        (i.version || 1) === latest.get(i.id).item.version
      )
        pastPass.add(i.id)
    }
  }
  const treeSave = rows.find((r) => r.type === 'outline-saved')
  const kept = new Map((treeSave?.retained || []).map((x) => [x.id, x]))
  const available = page.qa.checks[1].pass
  page.qaCases = qaCases(rows, input.items, page.qa.key)
  const items = input.items.map((def) => {
    const last = latest.get(def.id)
    const summary = last?.summary
    const frozen = contract?.items.find((i) => i.id === def.id)
    const same =
      frozen && frozen.text === def.text && frozen.expected === def.expected
    const tests = same ? contract.tests.filter((t) => t.id === def.id) : []
    const basis =
      page.qa.context &&
      hash(
        JSON.stringify([
          page.qa.context,
          ...(def.origin !== 'outline' ? [page.qa.designDigest] : []),
          policy,
          def.id,
          def.version,
          def.text,
          def.expected,
          def.skill?.digest,
          input.items
            .filter((i) => i.requirementId === def.id)
            .map((i) => i.skill?.digest),
          same ? frozen.criteria : null,
          tests,
        ]),
      )
    const prior = kept.get(def.id)
    // Reuse only browser evidence for an identical program and viewport.
    // A stale design still needs a fresh comparison and manual approvals never transfer.
    const designOnly =
      !!basis &&
      def.origin === 'outline' &&
      summary?.designDigest &&
      summary.designDigest !== page.qa.designDigest &&
      summary.featureBases?.[def.id] === basis &&
      last.item.status === 'pass' &&
      tests.length > 0 &&
      summary.rounds === 2 &&
      last.item.results?.length >= tests.length &&
      last.item.results.every((t) => t.status === 'pass') &&
      last.run.records?.length === (page.designs.length || 1) &&
      tests.every((test, index) =>
        reusablePasses({
          first: last.run.firstRecords?.map((key) => byKey.get(key)),
          last: last.run.records.map((key) => byKey.get(key)),
          id: def.id,
          title: test.title,
          index,
          count: tests.length,
          at: summary.at,
        }),
      )
    const retained =
      designOnly ||
      (!!basis &&
        prior?.basis === basis &&
        prior.resultKey === (last?.key || ''))
    const current =
      !!summary &&
      (retained ||
        (summary.version === page.qa.key &&
          summary.key === input.key &&
          summary.fingerprint === fingerprint &&
          (summary.policy === policy || (!summary.policy && legacy))))
    const raw = current
      ? last.item
      : !last && legacy
        ? saved.items.find((i) => i.id === def.id)
        : null
    const base = raw?.baseOutcome ? { ...raw, ...raw.baseOutcome } : raw
    const item = base?.attested ? { ...base, ...base.attested } : base
    const status = item?.status || 'unknown'
    const decision = decisions.get(def.id)
    const resultKey = last?.key || ''
    const active =
      !!decision &&
      ((retained && !designOnly && prior?.decisionKey === decision.key) ||
        (decision.version === page.qa.key &&
          decision.resultKey === resultKey &&
          decision.policy === policy &&
          decision.fingerprint === fingerprint &&
          decision.spec === input.key))
    const confirmed = active && !!decision.confirmed
    const approved = active && !!decision.approved
    const implementation = !available
      ? 'missing'
      : (active && decision.implementation) ||
        (status === 'pass' || confirmed
          ? 'implemented'
          : item?.results?.some((t) => t.status === 'pass')
            ? 'partial'
            : current && ['fix', 'implement'].includes(summary.mode)
              ? 'attempted'
              : 'unknown')
    const stale = (!!last && !current) || (!!decision && !active && !current)
    const previous = changes.get(def.id)?.previous
    const tracked = {
      ...item,
      ...def,
      tests,
      basis,
      designBasis: hash(
        JSON.stringify([basis, page.qa.designDigest || page.qa.key]),
      ),
      decisionKey: active ? decision.key : undefined,
      carried: current && retained && summary.version !== page.qa.key,
      status,
      implementation,
      confirmed,
      approved,
      stale,
      previous,
      regression: status === 'fail' && pastPass.has(def.id),
      last: last && {
        status: last.item.status,
        at: summary.at,
        version: summary.version,
        reason: last.item.reason,
      },
      resultKey,
      token: hash(
        JSON.stringify([
          resultKey,
          decision?.key,
          page.qaCases
            .filter((c) => c.item === def.id)
            .map((c) => [c.key, c.result?.key]),
          policy,
          fingerprint,
          input.key,
          page.qa.key,
        ]),
      ),
      eligible:
        available &&
        implementation === 'implemented' &&
        (status === 'pass' || confirmed) &&
        !['blocked', 'fail'].includes(status),
    }
    // The page hash changes when a sibling is edited. Only carry evidence
    // matching the feature's own statement, version, code, policy and resources.
    for (const c of page.qaCases) {
      if (c.item !== def.id || !c.result) continue
      const outcome = c.result
      if (
        outcome.basis &&
        (outcome.basis !== basis ||
          outcome.program !== hash(JSON.stringify([c.title, c.steps])))
      )
        c.status = 'stale'
      else if (
        retained &&
        current &&
        outcome.itemVersion === def.version &&
        (outcome.basis === basis || outcome.version === summary.version) &&
        outcome.status === 'pass' &&
        outcome.by === 'browser' &&
        c.steps.length
      )
        c.status = 'pass'
    }
    const gated = gateItem(tracked, page.qaCases)
    if (def.origin === 'outline') {
      const first = last?.run.firstRecords?.map((k) => byKey.get(k))
      const final = last?.run.records?.map((k) => byKey.get(k))
      const automatic = tests.map((test, index) => {
        const matching = (item?.results || []).filter(
          (r, k) => k % tests.length === index && r.title === test.title,
        )
        const result = matching.find((r) => r.status !== 'pass') || matching[0]
        const status = stale ? 'stale' : result?.status || 'pending'
        const reuse =
          status === 'pass' &&
          current &&
          summary.rounds === 2 &&
          final?.length === (page.designs.length || 1)
            ? reusablePasses({
                first,
                last: final,
                id: def.id,
                title: test.title,
                index,
                count: tests.length,
                at: summary.at,
              })
            : null
        return {
          ...test,
          builtIn: true,
          key: 'test-' + index,
          status: status === 'pass' && !reuse ? 'stale' : status,
          reuse,
          result:
            result?.status === 'pending'
              ? undefined
              : result && {
                  ...result,
                  by: 'browser',
                  at: result.at || summary?.at,
                },
        }
      })
      gated.testRows = [
        ...page.qaCases.filter((c) => c.item === def.id),
        ...automatic,
      ]
    }
    return gated
  })
  const valid =
    saved?.key === input.key &&
    saved.fingerprint === fingerprint &&
    (saved.policy === policy || legacy)
  page.verification = {
    ...(valid ? saved : {}),
    ...verdict(items),
    implementedVersion:
      items.length === kept.size &&
      items.every((i) => i.basis && kept.get(i.id)?.basis === i.basis)
        ? treeSave?.implementedVersion
        : undefined,
    items,
    approved: items.filter((i) => i.approved).length,
    policy,
    fingerprint,
    spec: input.key,
  }
  page.candidates = candidates(root, page, items, rows)
}

export function decide(root, page, b) {
  const report = page.verification
  const i = report?.items.find((x) => x.id === b.item)
  if (!i || i.token !== b.token)
    throw Error('검증 결과가 바뀌었습니다. 다시 확인하세요.')
  if (
    i.requiredTests &&
    !i.requiredTests.met &&
    (b.value === true || b.value === 'implemented')
  )
    throw Error('이 기능의 필수 테스트를 모두 통과해야 합니다.')
  const row = {
    type: 'decision',
    version: page.qa.key,
    item: i.id,
    resultKey: i.resultKey,
    policy: report.policy,
    fingerprint: report.fingerprint,
    spec: report.spec,
    confirmed: i.confirmed,
    approved: false,
    implementation: i.implementation,
    kind: b.kind,
    value: b.value,
    note: String(b.note || '')
      .trim()
      .slice(0, 1000),
  }
  if (
    b.kind === 'implementation' &&
    ['missing', 'partial', 'implemented', 'unknown'].includes(b.value)
  ) {
    if (!page.qa.checks[1].pass && b.value !== 'missing')
      throw Error('구현 파일이 없습니다.')
    row.implementation = b.value
    row.confirmed = false
  } else if (b.kind === 'confirm' && typeof b.value === 'boolean') {
    if (b.value && (!page.qa.checks[1].pass || !row.note))
      throw Error('직접 확인한 근거를 남겨 주세요.')
    row.confirmed = b.value
    if (b.value) row.implementation = 'implemented'
    else row.implementation = i.status === 'pass' ? 'implemented' : 'unknown'
  } else if (b.kind === 'approve' && typeof b.value === 'boolean') {
    if (b.value && !i.eligible)
      throw Error('실패 또는 차단을 해결하고 확인 근거를 남겨 주세요.')
    row.approved = b.value
  } else throw Error('검수 항목을 확인하세요.')
  event(root, page.id, row)
}

export function reportFor(nodes) {
  const pages = nodes.filter((p) => p.qa)
  const items = pages.flatMap((p) =>
    p.verification.items.map((i) => ({
      ...i,
      page: p.id,
      files: p.fields.owns,
      revision: p.qa.key,
    })),
  )
  const count = (predicate) => items.filter(predicate).length
  return {
    ...verdict(items),
    complete: items.length > 0 && items.every((i) => i.approved),
    automaticComplete:
      items.length > 0 && items.every((i) => i.status === 'pass'),
    implemented: count((i) => i.implementation === 'implemented'),
    partial: count((i) => i.implementation === 'partial'),
    missing: count((i) => i.implementation === 'missing'),
    confirmed: count((i) => i.confirmed),
    approved: count((i) => i.approved),
    remaining: count((i) => !i.approved),
    unverified: count((i) => i.status !== 'pass'),
    blocked: count((i) => i.status === 'blocked'),
    stale: count((i) => i.stale),
    regressions: count((i) => i.regression),
    candidates: pages.flatMap((p) =>
      p.candidates.map((c) => ({ ...c, page: p.id })),
    ),
    items,
  }
}
