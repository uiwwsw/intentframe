import { Worker, parentPort, workerData } from 'node:worker_threads'
import { readFileSync, existsSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { safe } from './guard.mjs'
import { runAgent, requestFor } from './agent.mjs'

// Agent execution blocks its own thread only. The HTTP server stays responsive.
if (workerData?.intentFlow && parentPort) {
  try {
    const { root, id, revision, feedback, task } = workerData
    const result = runAgent(root, id, {
      execute: true,
      revision,
      feedback,
      task,
    })
    parentPort.postMessage({
      problem: result.question,
      items: result.items,
      revision: result.revision,
    })
  } catch (e) {
    parentPort.postMessage({ problem: e.message })
  }
}
export function execute(root, id, revision, feedback, task) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { intentFlow: true, root, id, revision, feedback, task },
    })
    worker.once('message', resolve)
    worker.once('error', reject)
    worker.once('exit', () => reject(Error('실행이 중단되었습니다.')))
  })
}

export function workflow(root, read, run = execute) {
  const file = safe(root, '.intentframe/flow.json')
  let previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  let active = null
  function record(value) {
    const tmp = file + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(value), { flag: 'wx' })
    renameSync(tmp, file)
    previous = value
  }
  function snapshot() {
    const state = read()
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
          receipt?.key === p.qa.key ||
          (p.qa.capture &&
            p.qa.checked.length > 0 &&
            p.qa.checks
              .filter((c) => c.index !== undefined)
              .every((c) => c.pass)))
      )
      if (!p.implemented) queue.push(p.id)
    }
    pages.forEach(visit)
    const issues = state.errors.filter(
      (e) => !state.mismatches.some((m) => m.error === e),
    )
    for (const id of queue) {
      const node = pages.find((p) => p.id === id)
      for (const issue of requestFor(node, state.usage).issues)
        issues.push(id + ' · ' + issue)
    }
    const phase = active
      ? 'running'
      : issues.length
        ? 'blocked'
        : !queue.length
          ? pages.every((p) =>
              p.verification
                ? p.verification.complete &&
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
        current: active?.id,
        stage: active?.stage,
        pausing: !!active?.pause,
        reason:
          phase === 'paused'
            ? previous.reason || '이전 실행이 종료되었습니다.'
            : '',
        last: previous.id,
      },
    }
  }
  async function loop(queue, revision) {
    try {
      for (const id of queue) {
        active.id = id
        record({ id })
        const { problem, revision: expected } = await run(
          root,
          id,
          revision,
          undefined,
          {
            stage: (s) => {
              active.stage = s
            },
            paused: () => active.pause,
          },
        )
        if (problem) throw Error(problem)
        const next = snapshot()
        if (expected && next.revision !== expected)
          throw Error('작업 중 파일이 바뀌었습니다.')
        if (next.flow.queue.includes(id)) throw Error('구현 파일을 확인하세요.')
        revision = next.revision
        if (active.pause) {
          record({ id, reason: '현재 페이지까지 저장했습니다.' })
          return
        }
      }
      record({})
    } catch (e) {
      record({ id: active.id, reason: e.message })
    } finally {
      active = null
    }
  }
  return {
    snapshot,
    get busy() {
      return !!active
    },
    pause() {
      if (active) active.pause = true
    },
    start(revision) {
      const current = snapshot()
      if (
        active ||
        revision !== current.revision ||
        !['ready', 'paused'].includes(current.flow.phase)
      )
        throw Error('현재 상태를 새로 확인하세요.')
      active = { pause: false }
      return loop(current.flow.queue, revision)
    },
  }
}
