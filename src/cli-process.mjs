import { spawn, spawnSync } from 'node:child_process'
import { join } from 'node:path'

function terminate(child) {
  if (!child.pid) return
  if (process.platform === 'win32') {
    if (child.exitCode !== null || child.signalCode) return
    const status = spawnSync(
      join(process.env.SystemRoot, 'System32', 'taskkill.exe'),
      ['/pid', String(child.pid), '/T', '/F'],
      {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      },
    ).status
    if (status !== 0) child.kill('SIGKILL')
    return
  }
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch (e) {
    if (e.code !== 'ESRCH') child.kill('SIGKILL')
  }
}

// Collect the provider's final JSON in memory. Only activity notifications
// leave this function before close, never chunks of prompts or provider logs.
export function runCli(
  file,
  args,
  { cwd, env, input, signal, timeout, onActivity, maxBuffer },
) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve({ error: { code: 'ABORT_ERR' } })
    const child = spawn(file, args, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
    })
    let error, timer
    const abort = () => stop('ABORT_ERR')
    const cleanup = () => terminate(child)
    process.once('exit', cleanup)
    const interrupt = () => stop('ABORT_ERR')
    process.once('SIGINT', interrupt)
    process.once('SIGTERM', interrupt)
    function stop(code) {
      if (error) return
      error = { code }
      terminate(child)
    }
    const collect = (stream) => {
      const chunks = []
      let bytes = 0
      stream.on('error', (e) => stop(e.code))
      stream.on('data', (chunk) => {
        if (error) return
        bytes += chunk.length
        if (bytes > maxBuffer) return stop('ENOBUFS')
        chunks.push(chunk)
        onActivity?.()
      })
      return () => (error ? '' : Buffer.concat(chunks).toString('utf8'))
    }
    const stdout = collect(child.stdout)
    const stderr = collect(child.stderr)
    child.on('error', (e) => {
      error ??= e
    })
    child.stdin.on('error', (e) => {
      if (e.code !== 'EPIPE') stop(e.code)
    })
    child.once('close', (status, signalCode) => {
      process.off('exit', cleanup)
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', interrupt)
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      resolve({
        error,
        status,
        signal: signalCode,
        stdout: stdout(),
        stderr: stderr(),
      })
    })
    signal?.addEventListener('abort', abort, { once: true })
    if (timeout > 0) timer = setTimeout(() => stop('ETIMEDOUT'), timeout)
    child.stdin.end(input)
  })
}
