import { walkOutline, withOutline } from './outline.mjs'
import { inspectScreen } from './scene.mjs'
import { projectInputs } from './config.mjs'
import { storagePlan } from './storage.mjs'
import { deliveryAssets, inspectDelivery } from './delivery.mjs'
import { checkSteps } from './test-runner.mjs'
import { monkey, testPolicy } from './final-tests.mjs'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import {
  openSync,
  readSync,
  closeSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { appDir, safe, hash, manifestFile } from './guard.mjs'
import { comparePixels } from './compare.mjs'
import { analyze } from './analyze.mjs'
import { prepareLoading } from './loading.mjs'
import { exampleRuntime } from './feature-state.mjs'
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
  // Bind reusable checks to code, resources and the brief outside the tree.
  // The individual statement and expected outcome are checked in track().
  const references = new Map()
  for (const p of relevant)
    for (const r of p.resources) {
      if (
        r.key !== 'design' ||
        !r.file ||
        !report.lock[r.file] ||
        !r.file.toLowerCase().endsWith('.png')
      )
        continue
      const file = r.file
      if (
        relevant.some(
          (x) =>
            x.fields.owns.includes(file) ||
            x.resources.some((y) => y.file === file && y.key !== 'design'),
        )
      )
        continue
      const fd = openSync(safe(root, file), 'r')
      try {
        const header = Buffer.alloc(24)
        if (
          readSync(fd, header, 0, 24, 0) === 24 &&
          header.subarray(0, 16).toString('hex') ===
            '89504e470d0a1a0a0000000d49484452'
        )
          references.set(file, header.toString('hex'))
      } finally {
        closeSync(fd)
      }
    }
  const designDigest = hash(
    JSON.stringify([...references.keys()].map((f) => [f, report.lock[f]])),
  )
  const context =
    node.outline &&
    hash(
      JSON.stringify(
        inputs.map((f) => [
          f,
          f === node.file
            ? withOutline(
                readFileSync(safe(root, f), 'utf8'),
                {
                  ...node.outline,
                  items: [],
                },
                true,
              )
            : f === 'intent.md'
              ? projectInputs(readFileSync(safe(root, f), 'utf8'))
              : (references.get(f) ?? report.lock[f]),
        ]),
      ),
    )
  const base = hash(
    JSON.stringify(
      inputs.map((f) => [
        f,
        f === 'intent.md'
          ? hash(projectInputs(readFileSync(safe(root, f), 'utf8')))
          : report.lock[f],
      ]),
    ),
  )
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
  const criteria = [
    ...(node.fields.acceptance ??
      (node.outline ? [] : node.fields.requirements) ??
      []),
  ]
  if (node.outline)
    walkOutline(node.outline.items, (i) => criteria.push(i.statement))
  const checks = [
    { name: '명세 및 연결 자료', pass: valid },
    { name: '구현 파일', pass: ready },
    {
      name: '변경 검토 및 동기화',
      pass: valid && ready && !report.drift.some((f) => inputs.includes(f)),
    },
    {
      name: '진입 · 렌더링 · 이탈 · 재진입',
      pass: qa.capture?.lifecycle?.pass === true,
    },
    ...criteria.map((name, index) => ({
      name,
      index,
      pass: qa.checked.includes(index),
    })),
  ]
  const policy = {
    pixels: !!node.settings?.pixelPerfect,
    monkey: !!node.settings?.monkeyTest,
    ...testPolicy(root, node.id, design),
  }
  const life = qa.capture?.lifecycle
  if (node.settings?.output && node.settings.output !== 'web')
    checks.push({
      name: life?.delivery?.reason || '결과물 유형 검증',
      pass: life?.delivery?.pass === true,
    })
  if (policy.pixels)
    checks.push({
      name: '원본 픽셀 차이 0개',
      pass: !!(life?.policy?.pixels && qa.capture.score?.exact),
    })
  if (policy.monkey)
    checks.push({
      name: '몽키 테스트 ' + (node.settings?.monkeyCount ?? 50) + '회',
      pass: !!life?.monkey?.pass,
    })
  if (policy.plan)
    checks.push({ name: '기획서 시나리오', pass: !!life?.planPass })
  const count = checks.filter((c) => c.pass).length
  return {
    key,
    context,
    designDigest,
    policy,
    checks,
    count,
    percent: Math.floor((count * 100) / checks.length),
    checked: qa.checked,
    capture: qa.capture,
  }
}

export async function preview(root, framework, testing = false, feature) {
  const report = analyze(root)
  const app = report.existing ? root : safe(root, appDir)
  const source = report.existing ? undefined : prepareLoading(root, report)
  if (framework === 'vanilla') {
    const server = await serve(
      app,
      0,
      source && feature ? source + exampleRuntime(feature) : source,
      report.existing,
      deliveryAssets(report),
      storagePlan(report.settings, report.existing).database === 'sqlite'
        ? { root, testing }
        : undefined,
    )
    return {
      port: server.address().port,
      isolatedStore:
        testing &&
        storagePlan(report.settings, report.existing).database === 'sqlite',
      close: () => server.close(),
    }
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
        fs: {
          deny: [
            '.env',
            '.env.*',
            '*.{crt,pem}',
            '**/.git/**',
            '**/.intentframe/qa/**',
            '**/.intentframe/requirements/**',
            '**/.intentframe/tests/**',
            '**/intent.md',
            '**/routes/**',
            '**/resources/**',
            '**/.intentframe/*.{json,jsonl}',
          ],
          allow: [app, safe(root, 'node_modules')],
        },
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

// Decode the reference in a separate browser context, never in the generated app.
async function prepare(browser, proof) {
  const canvas = await browser.newPage({ javaScriptEnabled: true })
  await canvas.route('**/*', (route) => route.abort())
  const size = await canvas.evaluate(
    async ({ url, density }) => {
      const image = new Image()
      image.src = url
      await image.decode()
      const { naturalWidth: w, naturalHeight: h } = image
      const scale = Math.max(
        density,
        w / 12000,
        h / 12000,
        Math.sqrt((w * h) / 12000000),
      )
      document.body.append(image)
      return {
        native:
          scale === density &&
          w % density === 0 &&
          h % density === 0 &&
          w * h <= 12000000 &&
          w <= 12000 &&
          h <= 12000,
        width: Math.max(1, Math.floor(w / scale)),
        height: Math.max(1, Math.floor(h / scale)),
      }
    },
    { url: proof.url, density: proof.density },
  )
  return { canvas, ...size }
}
async function paired(canvas, bytes, width, height) {
  await canvas.addScriptTag({
    content: 'window.comparePixels = ' + comparePixels.toString(),
  })
  return canvas.evaluate(
    async ({ url, width, height }) => {
      const displayed = new Image()
      displayed.src = url
      await displayed.decode()
      const sheet = document.createElement('canvas')
      sheet.width = width * 2
      sheet.height = height
      const ctx = sheet.getContext('2d')
      ctx.drawImage(document.images[0], 0, 0, width, height)
      ctx.drawImage(displayed, width, 0, width, height)
      const score = window.comparePixels(
        ctx.getImageData(0, 0, width, height).data,
        ctx.getImageData(width, 0, width, height).data,
      )
      return { score, png: sheet.toDataURL('image/png').split(',')[1] }
    },
    { url: 'data:image/png;base64,' + bytes.toString('base64'), width, height },
  )
}

export async function capture(root, framework, path, width, height, proof) {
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
  const server = await preview(root, framework, true, proof?.feature)
  let browser, profile
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    let canvas
    let ratio = 1
    if (proof?.url) {
      const prepared = await prepare(browser, proof)
      ;({ canvas, width, height } = prepared)
      if (proof.policy?.pixels) {
        if (!prepared.native)
          throw Error('원본 픽셀 검사를 위해 시안 크기와 배율을 확인하세요.')
        ratio = proof.density
      }
    }
    if (proof) Object.assign(proof, { width, height })
    const device = {
      viewport: { width, height },
      deviceScaleFactor: ratio,
      hasTouch: ['ios', 'android', 'mobile-web', 'pwa'].includes(proof?.output),
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    }
    if (proof?.output === 'pwa') {
      profile = await chromium.launchPersistentContext('', {
        channel: 'chrome',
        headless: true,
        ...device,
      })
    }
    const page = profile
      ? (profile.pages()[0] ?? (await profile.newPage()))
      : await browser.newPage(device)
    const origin = 'http://127.0.0.1:' + server.port
    await page.context().routeWebSocket('**/*', (socket) => socket.close())
    await page
      .context()
      .route('**/*', (route) =>
        new URL(route.request().url()).origin === origin &&
        (['GET', 'HEAD'].includes(route.request().method()) ||
          (server.isolatedStore &&
            route.request().method() === 'POST' &&
            route.request().url() === origin + '/__intentframe/store'))
          ? route.continue()
          : route.abort(),
      )
    const errors = []
    page.on(
      'pageerror',
      (err) => errors.length < 5 && errors.push(err.message.slice(0, 300)),
    )
    const lifecycle = {
      pass: false,
      errors,
      stage: '진입',
      recordFeatures: proof?.recordFeatures !== false,
    }
    if (proof) proof.lifecycle = lifecycle
    const start = Date.now()
    const target = origin + (proof?.feature?.url || path)
    const response = await page.goto(target, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    })
    lifecycle.domMs = Date.now() - start
    if (!response?.ok()) throw Error('진입 실패 · HTTP ' + response?.status())
    async function visible() {
      if (
        new URL(page.url()).pathname !== new URL(target).pathname ||
        new URL(page.url()).origin !== origin
      )
        throw Error('요청한 페이지와 실제 경로가 다릅니다.')
      await page.waitForFunction(
        () => {
          if (!document.body) return false
          const nodes = document.querySelectorAll(
            'body *:not(script,style,link,meta,noscript,template)',
          )
          const shown = (e) => {
            const r = e.getBoundingClientRect()
            return (
              r.width > 0 &&
              r.height > 0 &&
              r.bottom > 0 &&
              r.right > 0 &&
              r.top < innerHeight &&
              r.left < innerWidth &&
              e.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
              })
            )
          }
          if (
            document.querySelector('[data-intent-loading],[aria-busy="true"]')
          )
            return false
          return [document.body, ...nodes].some(
            (e) =>
              shown(e) &&
              ([...e.childNodes].some(
                (c) => c.nodeType === 3 && c.textContent.trim(),
              ) ||
                e.matches('canvas,svg,video,input,textarea,button') ||
                (e.matches('img') && e.naturalWidth > 0)),
          )
        },
        null,
        { timeout: 5000 },
      )
      await page.waitForLoadState('load', { timeout: 15000 })
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        )
      })
      return page.evaluate(() => ({
        overflow: Math.max(
          0,
          document.documentElement.scrollWidth - innerWidth,
        ),
        brokenImages: [...document.images].filter(
          (img) => img.complete && img.currentSrc && !img.naturalWidth,
        ).length,
        controls: document.querySelectorAll(
          'a[href],button,input,textarea,select',
        ).length,
        fcp:
          Math.round(
            performance.getEntriesByName('first-contentful-paint')[0]
              ?.startTime || 0,
          ) || null,
      }))
    }
    lifecycle.stage = '렌더링'
    lifecycle.entry = await visible()
    lifecycle.delivery = await inspectDelivery(
      page,
      proof?.output,
      lifecycle.entry,
    )
    lifecycle.readyMs = Date.now() - start
    if (proof?.mapScreen)
      lifecycle.elements = await page.evaluate(inspectScreen)
    const bytes = await page.screenshot({
      animations: 'disabled',
      type: 'png',
      style: 'nextjs-portal{display:none!important}',
    })
    if (proof?.compareOnly) {
      if (!canvas || errors.length)
        throw Error('상태 캡처 실패 · 시안과 실행 화면을 확인하세요.')
      const result = await paired(canvas, bytes, width * ratio, height * ratio)
      proof.pair = Buffer.from(result.png, 'base64')
      proof.score = result.score
      return bytes
    }
    lifecycle.steps = []
    const screenshot = () =>
      page.screenshot({
        animations: 'disabled',
        type: 'png',
        style: 'nextjs-portal{display:none!important}',
      })
    async function recordStep(kind) {
      if (!lifecycle.recordFeatures) return
      const image = await screenshot().catch(() => null)
      if (image)
        proof.interactions.push({
          index: lifecycle.steps.length - 1,
          kind,
          image,
        })
    }
    const scenarios = proof?.scenarios || []
    if (proof) proof.interactions = []
    const checkVisible = async (text) => {
      const shown = page
        .getByText(text, { exact: true })
        .filter({ visible: true })
      await shown.first().waitFor({ state: 'visible', timeout: 3000 })
    }
    for (const scenario of scenarios) {
      const [button, shows, onReturn] = scenario.split('→').map((s) => s.trim())
      const step = { button, shows, onReturn, pass: false }
      lifecycle.steps.push(step)
      try {
        if (lifecycle.steps.length > 1) {
          await page.goto(target, { waitUntil: 'load', timeout: 15000 })
          await visible()
        }
        const result = page
          .getByText(shows, { exact: true })
          .filter({ visible: true })
        if (await result.count())
          throw Error('클릭 전부터 기대 문구가 표시됩니다.')
        await page
          .getByRole('button', { name: button, exact: true })
          .click({ timeout: 3000 })
        await checkVisible(shows)
        step.shown = true
        await recordStep('image')
        if (page.url() !== target)
          await page.goto(target, { waitUntil: 'load', timeout: 15000 })
        if (onReturn) {
          await page.goto('about:blank')
          await page.goBack({ waitUntil: 'load', timeout: 15000 })
          await checkVisible(onReturn)
          step.returned = true
          await recordStep('returnedImage')
        }
        step.pass = true
      } catch (e) {
        step.reason = e.message.split('\n')[0].slice(0, 160)
        await recordStep('failureImage')
      }
    }
    if (page.url() !== target)
      await page.goto(target, { waitUntil: 'load', timeout: 15000 })
    lifecycle.stage = '이탈'
    await page.keyboard.press('Tab')
    lifecycle.focused = await page.evaluate(
      () => document.activeElement?.tagName || '',
    )
    const away = origin + '/__intentframe_leave__'
    await page.route(away, (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<title>Exit</title><main>Exit</main>',
      }),
    )
    await page.goto(away, { waitUntil: 'load', timeout: 10000 })
    lifecycle.left = page.url() === away
    lifecycle.stage = '재진입'
    const back = Date.now()
    const returned = await page.goBack({
      waitUntil: 'domcontentloaded',
      timeout: 15000,
    })
    if (returned && !returned.ok())
      throw Error('재진입 실패 · HTTP ' + returned.status())
    lifecycle.returned = await visible()
    lifecycle.returnMs = Date.now() - back
    if (proof && lifecycle.recordFeatures)
      proof.returnImage = await screenshot().catch(() => null)
    lifecycle.policy = proof?.policy
    if (proof?.policy?.plan) {
      lifecycle.planIssues = proof.plan.issues
      lifecycle.planPass =
        !proof.plan.issues.length &&
        proof.plan.scenarios.length > 0 &&
        proof.plan.scenarios.every(
          (s) => lifecycle.steps[scenarios.indexOf(s)]?.pass,
        )
    }
    if (proof?.tests?.length) {
      lifecycle.tests = []
      const startTests = Date.now()
      async function runTest(test) {
        // Use a new in-memory database for every independent journey.
        const isolated = server.isolatedStore
          ? await preview(root, framework, true)
          : null
        try {
          return await checkSteps(
            browser,
            isolated
              ? target.replace(origin, 'http://127.0.0.1:' + isolated.port)
              : target,
            { width, height },
            test.steps,
            proof.recordTest
              ? (bytes) => proof.recordTest(lifecycle.tests.length, bytes)
              : undefined,
            !!isolated,
          )
        } finally {
          isolated?.close()
        }
      }
      for (const [index, test] of proof.tests.entries()) {
        const prior = proof.reusedTests?.[index]
        if (prior && !test.caseKey) {
          lifecycle.tests.push({ id: test.id, title: test.title, ...prior })
          continue
        }
        const result =
          Date.now() - startTests > 90000
            ? { status: 'blocked', reason: '자동 검사 시간 초과' }
            : await runTest(test)
        lifecycle.tests.push({
          id: test.id,
          title: test.title,
          ...(test.caseKey ? { caseKey: test.caseKey } : {}),
          ...result,
        })
      }
    }
    if (proof?.policy?.monkey) {
      lifecycle.monkey = await monkey(
        page,
        proof.seed ?? Date.now() >>> 0,
        proof.monkeyCount,
      )
      if (errors.length) lifecycle.monkey.pass = false
    }
    lifecycle.stage = '완료'
    lifecycle.pass =
      lifecycle.steps.every((s) => s.pass) &&
      lifecycle.left &&
      !errors.length &&
      [lifecycle.entry, lifecycle.returned].every(
        (v) => !v.overflow && !v.brokenImages,
      )
    if (canvas) {
      const result = await paired(canvas, bytes, width * ratio, height * ratio)
      proof.pair = Buffer.from(result.png, 'base64')
      proof.score = result.score
    }
    return bytes
  } finally {
    try {
      await Promise.all([profile?.close(), browser?.close()])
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
