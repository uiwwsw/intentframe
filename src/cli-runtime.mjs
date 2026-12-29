import { randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  futimesSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { safe } from './guard.mjs'

const directory = '.intentframe/running/'
const marker = (root, key) => safe(root, directory + 'active-' + key)

// Studio and terminal invocations share the project lock. Never accept a
// PID or command from the browser.
export function cliRuntime(root) {
  try {
    const metadata = safe(root, directory + 'runtime.json')
    if (!existsSync(metadata)) return null
    const { key, startedAt, minutes, id, agent } = JSON.parse(
      readFileSync(metadata, 'utf8'),
    )
    if (!/^[a-f0-9-]{36}$/.test(key) || !Number.isSafeInteger(startedAt))
      return null
    const pid = Number(readFileSync(safe(root, directory + 'pid'), 'utf8'))
    if (!Number.isSafeInteger(pid) || pid < 1) return null
    process.kill(pid, 0)
    const last = statSync(marker(root, key)).mtimeMs
    const now = Date.now()
    return {
      key,
      id,
      agent,
      minutes,
      elapsed: Math.max(0, Math.floor((now - startedAt) / 1000)),
      silent: Math.max(0, Math.floor((now - last) / 1000)),
    }
  } catch (e) {
    if (['ENOENT', 'ESRCH'].includes(e.code) || e instanceof SyntaxError)
      return null
    throw e
  }
}

export function stopCli(root, key) {
  if (!key || cliRuntime(root)?.key !== key)
    throw Error('이미 종료된 CLI 실행입니다.')
  // Unlink exactly this call's marker. A late click cannot stop the next call.
  unlinkSync(marker(root, key))
}

export function trackCli(root, id, agent, minutes) {
  const key = randomUUID()
  const startedAt = Date.now()
  const path = marker(root, key)
  const controller = new AbortController()
  const fd = openSync(path, 'wx', 0o600)
  try {
    writeFileSync(
      safe(root, directory + 'runtime.json'),
      JSON.stringify({ key, startedAt, minutes, id, agent }),
      { flag: 'wx', mode: 0o600 },
    )
  } catch (e) {
    closeSync(fd)
    throw e
  }
  const timer = setInterval(() => {
    if (!existsSync(path)) controller.abort()
  }, 250)
  timer.unref()
  let last = 0
  return {
    signal: controller.signal,
    onActivity() {
      const now = Date.now()
      if (now - last < 500) return
      last = now
      try {
        futimesSync(fd, now / 1000, now / 1000)
      } catch {
        // A timestamp failure must not discard a valid provider response.
      }
    },
    finish() {
      clearInterval(timer)
      closeSync(fd)
      // Claim the marker before accepting a response, including a response
      // that arrives between the stop click and the next polling tick.
      try {
        unlinkSync(path)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
        controller.abort()
      }
      return controller.signal.aborted
    },
  }
}
