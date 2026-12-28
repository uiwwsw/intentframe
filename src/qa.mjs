import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { appDir, safe, hash, manifestFile } from './guard.mjs'
import { serve } from './server.mjs'

const require = createRequire(import.meta.url)
const dir = '.intentframe/qa'
export function progress(root, report, node, design = '') {
  const ids = new Set([node.id, 'project'])
  for (const id of ids)
    for (const d of report.nodes.find((n) => n.id === id)?.dependencies ?? [])
      ids.add(d)
  const relevant = report.nodes.filter((n) => ids.has(n.id))
  const inputs = [
    manifestFile,
    ...relevant.flatMap((n) => [
      n.file,
      ...n.fields.owns,
      ...n.resources.map((r) => r.file).filter(Boolean),
    ]),
  ]
  const base = hash(JSON.stringify(inputs.map((f) => [f, report.lock[f]])))
  const key = design ? hash(base + '/' + design) : base
  const path = safe(root, dir + '/' + key + '.json')
  const qa = existsSync(path)
    ? JSON.parse(readFileSync(path, 'utf8'))
    : { checked: [] }
  if (qa.capture && !existsSync(safe(root, dir + '/' + key + '.png'))) {
    delete qa.capture
    qa.checked = []
  }
  const ready =
    node.fields.owns.length > 0 && node.fields.owns.every((f) => report.lock[f])
  const valid = !report.errors.some(
    (e) =>
      relevant.some((n) => e.startsWith(n.file) || e.startsWith(n.id + ' ')) ||
      !report.nodes.some(
        (n) => e.startsWith(n.id + ' ') || e.startsWith(n.file),
      ),
  )
  const criteria = node.fields.acceptance ?? node.fields.requirements ?? []
  const checks = [
    { name: '명세 및 연결 자료', pass: valid },
    { name: '구현 파일', pass: ready },
    {
      name: '변경 검토 및 동기화',
      pass: valid && ready && !report.drift.some((f) => inputs.includes(f)),
    },
    { name: '브라우저 렌더링', pass: !!qa.capture },
    ...criteria.map((name, index) => ({
      name,
      index,
      pass: qa.checked.includes(index),
    })),
  ]
  const count = checks.filter((c) => c.pass).length
  return {
    key,
    checks,
    count,
    percent: Math.floor((count * 100) / checks.length),
    checked: qa.checked,
    capture: qa.capture,
  }
}

async function preview(root, framework) {
  const app = safe(root, appDir)
  if (framework === 'vanilla') {
    const server = await serve(app, 0)
    return { port: server.address().port, close: () => server.close() }
  }
  if (framework === 'react') {
    const { createServer } = await import('vite')
    const server = await createServer({
      root: app,
      configFile: false,
      server: {
        host: '127.0.0.1',
        port: 0,
        hmr: false,
        fs: { allow: [app, safe(root, 'node_modules')] },
      },
    })
    await server.listen()
    return {
      port: server.httpServer.address().port,
      close: () => server.close(),
    }
  }
  if (framework !== 'next')
    throw Error('Custom QA requires a supported local preview')
  const probe = createServer()
  await new Promise((ok, fail) =>
    probe.once('error', fail).listen(0, '127.0.0.1', ok),
  )
  const port = probe.address().port
  await new Promise((ok) => probe.close(ok))
  const child = spawn(
    process.execPath,
    [
      require.resolve('next/dist/bin/next'),
      'dev',
      '--webpack',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      cwd: app,
      stdio: 'ignore',
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    },
  )
  const close = () => child.kill('SIGTERM')
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    await delay(200)
    try {
      await fetch('http://127.0.0.1:' + port, {
        signal: AbortSignal.timeout(3000),
      })
      return { port, close }
    } catch {}
  }
  close()
  throw Error('Next.js 시작 실패')
}

export async function capture(root, framework, path, width, height) {
  if (
    ![width, height].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= 12000,
    ) ||
    width * height > 12000000
  )
    throw Error('시안 크기가 캡처 범위를 초과합니다.')
  if (!/^\/(?!\/)[\p{L}\p{N}_~/-]*$/u.test(path))
    throw Error('실제 페이지 경로를 입력하세요.')
  const { chromium } = await import('playwright-core')
  const server = await preview(root, framework)
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    })
    const origin = 'http://127.0.0.1:' + server.port
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    )
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    const response = await page.goto(origin + path, {
      waitUntil: 'load',
      timeout: 45000,
    })
    if (
      !response?.ok() ||
      new URL(page.url()).pathname !== new URL(origin + path).pathname
    )
      throw Error('해당 경로를 렌더링하지 못했습니다.')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(
      () =>
        document.body.innerText.trim() ||
        document.querySelector('img,canvas,svg,video'),
      null,
      { timeout: 5000 },
    )
    if (errors.length) throw Error('브라우저 오류 · ' + errors[0])
    return await page.screenshot({
      animations: 'disabled',
      type: 'png',
      style: 'nextjs-portal{display:none!important}',
    })
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}

export function saveQA(root, progress, update, image) {
  mkdirSync(safe(root, dir), { recursive: true })
  const file = dir + '/' + progress.key
  if (image) writeFileSync(safe(root, file + '.png'), image)
  const { checked, capture } = progress
  writeFileSync(
    safe(root, file + '.json'),
    JSON.stringify({ checked, capture, ...update }),
  )
}
