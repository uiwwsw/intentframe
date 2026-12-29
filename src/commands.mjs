import { versionsFor } from './versions.mjs'
import { markdown } from './intake.mjs'
import { timeline, reportFor } from './tracking.mjs'
import { basename, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  statSync,
} from 'node:fs'
import { safe } from './guard.mjs'
import {
  checkAgent,
  doctor,
  installed,
  installCodex,
  loginCodex,
} from './local-cli.mjs'
import { setupPlan, setup } from './projects.mjs'
import { setAgent, readDocument, loadProject } from './config.mjs'
import { workflow } from './flow.mjs'
import {
  acceptAgentChoice,
  state,
  implement,
  snapshotPage,
  submitFeedback,
} from './studio.mjs'
import { evidence, history } from './history.mjs'
import { requestStatus } from './request-status.mjs'

export const localCommands = [
  'requirements',
  'report',
  'implement',
  'refine',
  'init',
  'migrate',
  'fix',
  'add',
  'doctor',
  'login',
  'agent',
  'status',
  'pause',
  'resume',
  'history',
  'versions',
]
const print = (value) => console.log(JSON.stringify(value, null, 2))
async function select(root, v) {
  if (v.agent) return checkAgent(v.agent)
  if (!process.stdin.isTTY || v.json || v['non-interactive']) return 'codex'
  const rows = await doctor(root)
  const selected =
    rows.find((r) => r.auth === 'ready')?.id ||
    rows.find((r) => r.installed)?.id ||
    'codex'
  console.log(
    rows.map((r) => r.id + ' · ' + r.name + ' · ' + r.label).join('\n'),
  )
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return checkAgent(
      (await rl.question('프로젝트 CLI [' + selected + '] ')).trim() ||
        selected,
    )
  } finally {
    rl.close()
  }
}

export async function command(root, cmd, target, v) {
  if (
    target &&
    ![
      'agent',
      'history',
      'versions',
      'doctor',
      'login',
      'add',
      'fix',
      'verify',
      'implement',
      'requirements',
      'refine',
    ].includes(cmd)
  )
    throw Error('명령 인수를 확인하세요.')
  if (cmd === 'login') {
    if (target !== 'codex') throw Error('intent login codex 를 사용하세요.')
    return loginCodex(root)
  }
  if (cmd === 'doctor') {
    const list = v.install
      ? await installCodex(root)
      : await doctor(root, target)
    if (
      target &&
      (!list[0].usable ||
        list[0].auth === 'login' ||
        (target === 'codex' && list[0].auth !== 'ready'))
    )
      process.exitCode = 1
    if (target && existsSync(safe(root, 'intent.md'))) {
      const configured = loadProject(root).settings.agent
      if (configured !== target) {
        list[0].projectAgent = configured
        list[0].warning =
          '현재 프로젝트는 ' +
          configured +
          '를 사용합니다. 전환하려면 npx intent agent ' +
          target +
          ' 실행 후 저장한 설정을 확인하세요.'
      }
    }
    if (v.json) return print(list)
    for (const row of list)
      console.log(
        [
          row.id,
          row.name,
          row.label,
          row.canInstall
            ? 'npx intent doctor codex --install'
            : row.usable && row.auth !== 'ready' && row.login,
          row.warning,
        ]
          .filter(Boolean)
          .join(' · '),
      )
    return
  }
  if (cmd === 'init' || cmd === 'migrate') {
    const plan = setupPlan(root)
    if (!plan || plan.issue)
      throw Error(
        plan?.issue ||
          '이미 설정된 프로젝트입니다. intent agent 로 CLI를 변경하세요.',
      )
    if (plan.existing && !v.accept)
      return print({
        existing: true,
        drafts: plan.drafts,
        next: 'intent migrate --accept --agent <cli>',
      })
    if (!plan.existing && cmd === 'migrate')
      throw Error('가져올 화면이 없습니다. intent init 을 사용하세요.')
    const agent = await select(root, v)
    setup(root, plan.signature, plan.drafts, {
      agent,
      brief: v.brief,
      purpose: v.purpose,
      database: v.database,
      infrastructure: v.infrastructure,
      output: v.output,
    })
    return print({
      agent,
      existing: plan.existing,
      next:
        plan.existing || v.brief
          ? 'intent plan'
          : 'routes/page.md에 첫 요구사항을 적어 주세요.',
    })
  }
  const flow = workflow(root, () => state(root, cmd === 'versions'), implement)
  if (cmd === 'agent') {
    const current = loadProject(root).settings.agent
    if (!target) return print({ agent: current, options: installed(root) })
    if (flow.busy) throw Error('진행 중인 작업을 먼저 일시정지하세요.')
    const path = safe(root, 'intent.md')
    const original = readFileSync(path, 'utf8')
    const next = setAgent(original, target)
    const doc = readDocument(next, 'intent.md')
    if (doc.errors.length) throw Error(doc.errors.join('\n'))
    if (next !== original) {
      const tmp = path + '.' + randomUUID()
      writeFileSync(tmp, next, {
        flag: 'wx',
        mode: statSync(path).mode & 0o777,
      })
      if (readFileSync(path, 'utf8') !== original || flow.busy)
        throw Error('파일 또는 실행 상태가 변경됐습니다.')
      renameSync(tmp, path)
      acceptAgentChoice(root, original, next, target)
    }
    return print({
      previous: current,
      agent: target,
      model: doc.settings.model,
      installed: installed(root).find((r) => r.id === target).installed,
    })
  }
  if (cmd === 'pause') flow.pause()
  const initial = flow.snapshot()
  if (cmd === 'refine')
    return print(
      initial.nodes
        .filter((p) => p.qa && (!target || p.id === target))
        .flatMap((p) => p.drafts.map((d) => ({ ...d, page: p.id }))),
    )
  if (cmd === 'report' && v.markdown)
    return console.log(markdown(initial.nodes))
  if (
    ['report', 'requirements'].includes(cmd) ||
    (cmd === 'status' && (v.failed || v.unverified || v.remaining))
  ) {
    const report = reportFor(state(root, true).nodes)
    if (cmd === 'report') return print(report)
    return print(
      report.items.filter(
        (i) =>
          (!target || i.page === target) &&
          (!v.failed || i.status === 'fail') &&
          (!v.unverified || i.status !== 'pass') &&
          (!v.remaining || !i.approved),
      ),
    )
  }
  if (cmd === 'history' && target?.startsWith('REQ-')) {
    const records = initial.nodes
      .filter((n) => n.qa)
      .flatMap((n) =>
        timeline(history(root, n.id), target).map((r) => ({
          ...r,
          page: n.id,
        })),
      )
    if (
      !records.length &&
      !reportFor(initial.nodes).items.some((i) => i.id === target)
    )
      throw Error('요구사항 ID를 확인하세요.')
    return print(records)
  }
  if (
    ['verify', 'implement'].includes(cmd) ||
    (cmd === 'fix' && target?.startsWith('REQ-'))
  ) {
    if (v.page || v.plan || v.from) throw Error('요구사항 ID만 지정하세요.')
    const ids = [...new Set((target || '').split(','))]
    const page = initial.nodes.find(
      (n) =>
        n.qa &&
        ids.every((id) => n.verification.items.some((i) => i.id === id)),
    )
    if (!page) throw Error('같은 페이지의 요구사항 ID를 확인하세요.')
    const selected = (n) =>
      n.verification.items.filter((i) => ids.includes(i.id))
    if (cmd !== 'verify' && !v.execute)
      return print({
        page: page.id,
        mode: cmd,
        executed: false,
        items: selected(page),
      })
    const result = await flow.exclusive(page.id, () =>
      implement(root, page.id, initial.revision, undefined, {
        ids,
        verifyOnly: cmd === 'verify',
        fix: cmd === 'fix',
      }),
    )
    if (result.problem) throw Error(result.problem)
    const items = selected(state(root).nodes.find((n) => n.id === page.id))
    if (items.some((i) => i.status !== 'pass'))
      process.exitCode = items.some((i) =>
        ['fail', 'blocked'].includes(i.status),
      )
        ? 1
        : 2
    return print({ page: page.id, mode: cmd, executed: true, items })
  }
  if (cmd === 'fix' || cmd === 'add') {
    if (flow.busy) throw Error('진행 중인 작업을 먼저 일시정지하세요.')
    const id = v.page || 'routes'
    let n = initial.nodes.find((p) => p.qa && p.id === id)
    if (!n) throw Error('페이지 ID를 확인하세요.')
    const previous =
      v.from &&
      history(root, id).find((r) => r.type === 'feedback' && r.key === v.from)
    if (v.from && !previous) throw Error('원본 요청을 확인하세요.')
    const additions = (previous?.additions || []).map((a) => ({
      name: a.name,
      text: evidence(root, id, a.digest).toString('utf8'),
    }))
    for (const arg of v.plan || []) {
      const path = safe(root, relative(root, resolve(root, arg)))
      const stat = statSync(path)
      if (!stat.isFile() || stat.size > 256000)
        throw Error('기획서 크기와 형식을 확인하세요.')
      additions.push({ name: basename(path), text: readFileSync(path, 'utf8') })
    }
    const message =
      target ||
      previous?.message ||
      (additions.length
        ? '추가 기획서 반영 · ' + additions.map((a) => a.name).join(', ')
        : '')
    if (!message.trim() || additions.length > 5)
      throw Error('요청을 적거나 기획서를 최대 5개까지 지정하세요.')
    let current = initial
    const variant = n.designs.includes(previous?.variant)
      ? previous.variant
      : n.designs[0] || ''
    function selection() {
      return variant ? n.variants[n.designs.indexOf(variant)] : n.qa
    }
    let captureFailed = false
    if (!selection().capture && n.settings.capture) {
      try {
        await snapshotPage(root, current, n, variant)
      } catch {
        captureFailed = true
      }
      current = flow.snapshot()
      if (current.revision !== initial.revision || flow.busy)
        throw Error('프로젝트가 변경됐습니다.')
      n = current.nodes.find((p) => p.id === id)
    }
    const execute = !!v.execute && !captureFailed
    const shot = selection().capture
    const result = await submitFeedback(
      root,
      flow,
      {},
      current,
      n,
      variant,
      selection(),
      {
        execute,
        updateBrief: execute,
        message,
        additions,
        kind:
          previous?.kind ||
          (cmd === 'add' ? (additions.length ? 'plan' : 'feature') : 'qa'),
        originRequest: previous?.key,
        captureFailed,
        record: shot?.record,
        point:
          shot && previous?.capture === shot.record ? previous.point : null,
      },
    )
    const warning = captureFailed
      ? '기준 화면 캡처 실패 · 요청만 보관했습니다.'
      : result.warning
    if (warning) process.exitCode = 1
    return print({
      page: id,
      request: result.request,
      executed: execute,
      warning,
    })
  }
  if (cmd === 'versions') {
    const page = initial.nodes.find(
      (p) => p.qa && p.id === (target || 'routes'),
    )
    if (!page) throw Error('페이지 ID를 확인하세요.')
    return print(versionsFor(root, page, initial.usage))
  }
  if (cmd === 'history') {
    const pages = initial.nodes.filter(
      (n) => n.qa && (!target || target === n.id),
    )
    if (!pages.length) throw Error('페이지 ID를 확인하세요.')
    return print(
      pages.flatMap((n) => {
        const rows = history(root, n.id)
        return rows
          .filter((r) => r.type === 'feedback')
          .map((r) => ({
            page: n.id,
            key: r.key,
            at: r.at,
            origin: r.originRequest,
            base: r.baseVersion,
            message: r.message,
            ...requestStatus(r, rows),
            files: r.additions?.map((f) => f.name),
            result: rows.find((x) => x.request === r.key && x.type === 'result')
              ?.version,
          }))
      }),
    )
  }
  const summary = (s) => ({
    agent: s.nodes[0].settings.agent,
    requirements: (({ items, candidates, ...counts }) => ({
      ...counts,
      candidates: candidates.length,
    }))(reportFor(s.nodes)),
    ...s.flow,
    pages: s.nodes
      .filter((n) => n.qa)
      .map((n) => ({
        id: n.id,
        implemented: n.implemented,
        passed: n.verification.passed,
        total: n.verification.total,
        complete:
          n.verification.total > 0 &&
          n.verification.approved === n.verification.total,
        automaticComplete: n.verification.complete,
        approved: n.verification.approved,
      })),
  })
  if (['status', 'pause'].includes(cmd)) return print(summary(initial))
  if (initial.flow.phase === 'blocked') process.exitCode = 1
  if (!v.execute || !['ready', 'paused'].includes(initial.flow.phase)) {
    if (v.execute && initial.flow.phase === 'running')
      throw Error('이미 실행 중입니다.')
    return print({ ...summary(initial), executed: false })
  }
  const pause = () => flow.pause()
  process.once('SIGINT', pause)
  try {
    await flow.start(initial.revision)
  } finally {
    process.off('SIGINT', pause)
  }
  const result = flow.snapshot()
  if (result.flow.phase !== 'done')
    process.exitCode = result.flow.phase === 'qa' ? 2 : 1
  print({ ...summary(result), executed: true })
}
