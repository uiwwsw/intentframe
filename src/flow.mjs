import {
  readFileSync,
  existsSync,
  renameSync,
  writeFileSync,
  mkdirSync,
  unlinkSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { event } from './history.mjs'
import { safe } from './guard.mjs'
import { runAgent, requestFor } from './agent.mjs'

// CLI I/O is asynchronous. Keep cancellation and process cleanup in the
// calling process, including when this is a direct terminal invocation.
export async function execute(root, id, revision, feedback, task) {
  try {
    const result = await runAgent(root, id, {
      execute: true,
      revision,
      feedback,
      task,
    })
    return {
      problem: result.question,
      items: result.items,
      manifest: result.manifest,
      changedFiles: result.changedFiles,
      revision: result.revision,
    }
  } catch (e) {
    return { problem: e.message, failure: e.failure }
  }
}

export function workflow(root, read, run = execute) {
  const file = safe(root, '.intentframe/flow.json')
  let previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  let active = null
  const dir = safe(root, '.intentframe/qa')
  const lease = safe(root, '.intentframe/qa/workflow.json')
  const pausePath = safe(root, '.intentframe/qa/pause.json')
  function owner() {
    if (!existsSync(lease)) return
    let info
    try {
      info = JSON.parse(readFileSync(lease, 'utf8'))
    } catch {
      throw Error('실행 잠금을 확인하세요.')
    }
    if (!Number.isSafeInteger(info.pid) || info.pid < 1)
      throw Error('실행 잠금을 확인하세요.')
    try {
      process.kill(info.pid, 0)
      return info
    } catch (e) {
      if (e.code !== 'ESRCH') throw e
    }
  }
  function paused() {
    return (
      active?.pause ||
      !!(
        active &&
        existsSync(pausePath) &&
        readFileSync(pausePath, 'utf8') === active.token
      )
    )
  }
  function record(value) {
    const tmp = file + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(value), { flag: 'wx' })
    renameSync(tmp, file)
    previous = value
  }
  function snapshot() {
    const state = read()
    if (!active)
      previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
    const external = active ? undefined : owner()
    const pages = state.nodes.filter((p) => p.qa)
    const queue = []
    const seen = new Set()
    function visit(p) {
      if (!p || seen.has(p.id)) return
      seen.add(p.id)
      for (const id of p.dependencies)
        visit(state.nodes.find((x) => x.id === id))
      if (!p.qa) return
      const receipt = state.usage.findLast((r) => r.id === p.id && r.applied)
      p.implemented = !!(
        p.qa.checks[0].pass &&
        p.qa.checks[1].pass &&
        ((p.existing && p.qa.checks[2].pass) ||
          ((receipt?.key === p.qa.key ||
            (receipt?.key &&
              receipt.key === p.verification?.implementedVersion)) &&
            (!receipt.scope ||
              p.verification?.items.every(
                (i) => i.approved || i.implementation === 'implemented',
              ))) ||
          (p.qa.capture &&
            p.qa.checked.length > 0 &&
            p.qa.checks
              .filter((c) => c.index !== undefined)
              .every((c) => c.pass)))
      )
      if (!p.implemented) queue.push(p.id)
    }
    pages.forEach(visit)
    // A provider can fail after writes but before review. Resume at verification.
    const unfinished = pages.find((p) => p.id === previous.id && p.implemented)
    if (!active && !external && previous.interrupted && unfinished)
      queue.unshift(unfinished.id)
    const issues = state.errors.filter(
      (e) => !state.mismatches.some((m) => m.error === e),
    )
    for (const id of queue) {
      const node = pages.find((p) => p.id === id)
      for (const issue of requestFor(node, state.usage).issues)
        issues.push(id + ' · ' + issue)
    }
    const phase =
      active || external
        ? 'running'
        : issues.length
          ? 'blocked'
          : !queue.length
            ? pages.every((p) =>
                p.verification
                  ? (p.verification.approved === undefined
                      ? p.verification.complete
                      : p.verification.total > 0 &&
                        p.verification.approved === p.verification.total) &&
                    p.qa.checks.slice(0, 3).every((c) => c.pass)
                  : p.qa.percent === 100,
              )
              ? 'done'
              : 'qa'
            : previous.id
              ? 'paused'
              : 'ready'
    return {
      ...state,
      flow: {
        phase,
        queue,
        issues,
        current: active?.id ?? (external ? previous.id : undefined),
        stage: active?.stage ?? (external ? previous.stage : undefined),
        pausing:
          paused() ||
          !!(
            external &&
            existsSync(pausePath) &&
            readFileSync(pausePath, 'utf8') === external.token
          ),
        reason:
          phase === 'paused'
            ? previous.reason || '이전 실행이 종료되었습니다.'
            : '',
        last: previous.id,
      },
    }
  }
  async function loop(queue, revision, feedback) {
    try {
      for (const id of queue) {
        active.id = id
        const verifyOnly = !!(
          previous.interrupted &&
          previous.id === id &&
          snapshot().nodes.find((p) => p.id === id)?.implemented
        )
        record({ id, interrupted: true })
        const {
          problem,
          revision: expected,
          failures,
          version,
        } = await run(
          root,
          id,
          revision,
          feedback?.page === id
            ? feedback
            : feedback
              ? { key: feedback.key, kind: 'feature' }
              : undefined,
          {
            stage: (s) => {
              active.stage = s
              record({ ...previous, stage: s })
            },
            paused,
            verifyOnly,
          },
        )
        if (problem) throw Error(problem)
        if (feedback)
          event(root, id, {
            type: 'result',
            request: feedback.key,
            version,
            revision: expected,
            failures: failures || [],
          })
        const next = snapshot()
        if (expected && next.revision !== expected)
          throw Error('작업 중 파일이 바뀌었습니다.')
        if (next.flow.queue.includes(id)) throw Error('구현 파일을 확인하세요.')
        revision = next.revision
        if (paused()) {
          record({ id, reason: '현재 페이지까지 저장했습니다.' })
          return
        }
      }
      record({})
    } catch (e) {
      if (feedback)
        event(root, feedback.page, {
          type: 'failure',
          request: feedback.key,
          reason: e.message,
        })
      record({ id: active.id, interrupted: true, reason: e.message })
    } finally {
      if (active && owner()?.token === active.token) unlinkSync(lease)
      active = null
    }
  }
  return {
    snapshot,
    get busy() {
      return !!(active || owner())
    },
    pause() {
      if (active) active.pause = true
      else {
        const runner = owner()
        if (runner) writeFileSync(pausePath, runner.token, { mode: 0o600 })
      }
    },
    async exclusive(id, run) {
      if (active || owner()) throw Error('이미 실행 중입니다.')
      mkdirSync(dir, { recursive: true })
      const token = randomUUID()
      if (existsSync(lease) && !owner()) unlinkSync(lease)
      writeFileSync(lease, JSON.stringify({ pid: process.pid, token, id }), {
        flag: 'wx',
        mode: 0o600,
      })
      active = { id, token }
      try {
        return await run()
      } finally {
        if (owner()?.token === token) unlinkSync(lease)
        active = null
      }
    },
    start(revision, scope, feedback) {
      const current = snapshot()
      if (
        active ||
        revision !== current.revision ||
        !['ready', 'paused'].includes(current.flow.phase)
      )
        throw Error('현재 상태를 새로 확인하세요.')
      mkdirSync(dir, { recursive: true })
      const token = randomUUID()
      if (existsSync(lease) && !owner()) unlinkSync(lease)
      writeFileSync(lease, JSON.stringify({ pid: process.pid, token }), {
        flag: 'wx',
        mode: 0o600,
      })
      active = { pause: false, token }
      return loop(
        scope
          ? current.flow.queue.filter((id) => scope.includes(id))
          : current.flow.queue,
        revision,
        feedback,
      )
    },
  }
}
