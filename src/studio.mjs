import { planSteps, testPolicy } from './final-tests.mjs'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  statSync,
} from 'node:fs'
import { dirname, extname } from 'node:path'
import { analyze } from './analyze.mjs'
import { hash, safe, lockFile } from './guard.mjs'
import { patch, readDocument } from './config.mjs'
import { progress, saveQA, capture, preview } from './qa.mjs'
import { usage, runAgent } from './agent.mjs'
import { archive, brief, event, history, evidence } from './history.mjs'
import { workflow, execute } from './flow.mjs'
import { setupPlan, setup, welcome } from './projects.mjs'
import { html } from './ui.mjs'

const types = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}
const recordingFile = '.intentframe/qa/record-features.json'
function recording(root, enabled) {
  const file = safe(root, recordingFile)
  if (enabled === undefined)
    return !existsSync(file) || JSON.parse(readFileSync(file, 'utf8')) === true
  if (typeof enabled !== 'boolean')
    throw Error('기능별 캡처 설정을 확인하세요.')
  mkdirSync(dirname(file), { recursive: true })
  const tmp = file + '.' + randomBytes(8).toString('hex')
  writeFileSync(tmp, JSON.stringify(enabled), { flag: 'wx', mode: 0o600 })
  renameSync(tmp, file)
  return enabled
}

function state(root) {
  const report = analyze(root)
  const nodes = report.nodes.map((n) => {
    const text = readFileSync(safe(root, n.file), 'utf8')
    const page = n.file.endsWith('/page.md') && n.fields.path
    const refs = [
      ...n.resources,
      ...(n.overrides.design ||
      (n.fields.design?.length && n.status.design !== 'Default')
        ? []
        : report.nodes[0].resources),
    ]
      .filter(
        (r) =>
          r.key === 'design' &&
          r.file &&
          Object.hasOwn(types, extname(r.file).toLowerCase()),
      )
      .map((r) => r.file)
    const designs = [...new Set(refs)]
    const qa = page ? progress(root, report, n) : null
    const variants = page
      ? designs.map((d) => progress(root, report, n, d))
      : []
    if (qa && variants.length) {
      qa.checks = qa.checks
        .slice(0, 3)
        .concat(...variants.map((v) => v.checks.slice(3)))
      qa.count = qa.checks.filter((c) => c.pass).length
      qa.percent = Math.floor((100 * qa.count) / qa.checks.length)
      qa.capture = variants.every((v) => v.capture)
      qa.checked = qa.checks
        .filter((c) => c.pass && c.index !== undefined)
        .map((c) => c.index)
    }
    return {
      ...n,
      text,
      rev: hash(text),
      designs,
      existing: report.existing,
      qa,
      variants,
    }
  })
  return {
    nodes,
    recordFeatures: recording(root),
    errors: report.errors,
    mismatches: report.mismatches,
    pending: report.pending,
    drift: report.drift,
    usage: usage(root),
    revision: hash(JSON.stringify(report.lock)),
  }
}

async function snapshotPage(root, current, node, variant, request) {
  const qa = variant ? node.variants[node.designs.indexOf(variant)] : node.qa
  if (!qa?.checks[1].pass) throw Error('구현 파일을 먼저 생성하세요.')
  const policy = qa.policy
  const plan = policy.plan
    ? planSteps(root, [...current.nodes[0].resources, ...node.resources])
    : { scenarios: [] }
  const proof = {
    recordFeatures: current.recordFeatures,
    policy,
    plan,
    scenarios: [
      ...new Set([...(node.fields.scenario || []), ...plan.scenarios]),
    ],
  }
  let design
  if (variant) {
    const path = safe(root, variant)
    if (statSync(path).size > 20 * 1024 * 1024) throw Error('이미지 최대 20 MB')
    const bytes = readFileSync(path)
    design = archive(root, node.id, bytes)
    proof.url =
      'data:' +
      types[extname(variant).toLowerCase()] +
      ';base64,' +
      bytes.toString('base64')
    proof.density = Number(variant.match(/@([234])x[.]\w+$/i)?.[1] || 1)
  }
  function archiveSteps() {
    if (!proof.recordFeatures) return
    for (const { index, kind, image } of proof.interactions || []) {
      if (!['image', 'failureImage', 'returnedImage'].includes(kind)) continue
      proof.lifecycle.steps[index][kind] = archive(root, node.id, image)
    }
  }
  let image
  try {
    image = await capture(
      root,
      current.nodes[0].settings.framework,
      node.fields.path[0],
      1280,
      800,
      proof,
    )
  } catch (e) {
    archiveSteps()
    event(root, node.id, {
      type: 'captureFailure',
      variant,
      request,
      lifecycle: proof.lifecycle,
      reason: e.message.slice(0, 500),
    })
    if (state(root).revision === current.revision)
      saveQA(root, qa, { checked: [], capture: null })
    throw e
  }
  if (state(root).revision !== current.revision)
    throw Error('캡처 중 파일 변경')
  const { width, height, score, lifecycle } = proof
  const returnImage =
    proof.recordFeatures && proof.returnImage
      ? archive(root, node.id, proof.returnImage)
      : undefined
  archiveSteps()
  const record = event(root, node.id, {
    type: 'capture',
    request,
    variant,
    revision: current.revision,
    ...brief(root, current.nodes[0], node),
    design,
    width,
    height,
    score,
    lifecycle,
    returnImage,
    actual: archive(root, node.id, image),
    pair: proof.pair ? archive(root, node.id, proof.pair) : undefined,
  })
  saveQA(
    root,
    qa,
    {
      checked: [],
      capture: {
        width,
        height,
        score,
        lifecycle,
        at: record.at,
        record: record.key,
        actual: record.actual,
      },
    },
    image,
  )
  return record
}

async function implement(root, id, revision, feedback) {
  const result = await execute(root, id, revision, feedback)
  if (result.problem) return result
  const latest = state(root)
  if (latest.revision !== result.revision) throw Error('작업 중 파일 변경')
  const page = latest.nodes.find((n) => n.id === id)
  const failures = []
  for (const variant of page.designs.length ? page.designs : ['']) {
    try {
      const record = await snapshotPage(
        root,
        latest,
        page,
        variant,
        feedback?.key,
      )
      if (!record.lifecycle.pass)
        failures.push((variant || page.id) + ' · 렌더링 검사 확인 필요')
    } catch (e) {
      failures.push(e.message)
    }
  }
  return { ...result, failures, version: page.qa.key }
}
export function studio(root, port, compose = false) {
  const nonce = randomBytes(24).toString('hex')
  let flow = null
  const context = { busy: false }
  let live, expiry
  function stopPreview() {
    clearTimeout(expiry)
    live?.close()
    live = null
  }
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return res.writeHead(403).end()
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'nonce-" +
        nonce +
        "'; connect-src 'self'; img-src 'self' data: blob:; frame-src http://127.0.0.1:*",
    )
    if (req.method === 'GET' && ['/', '/?edit'].includes(req.url)) {
      try {
        const plan = setupPlan(root)
        return res
          .writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
          .end(
            plan
              ? welcome(plan, nonce)
              : html(nonce, compose || req.url === '/?edit'),
          )
      } catch (e) {
        return res
          .writeHead(400, { 'Content-Type': 'text/plain;charset=utf-8' })
          .end(e.message)
      }
    }
    if (
      req.method !== 'POST' ||
      req.url !== '/api' ||
      req.headers['x-studio'] !== nonce
    )
      return res.writeHead(403).end()
    const send = (value, status = 200) =>
      res
        .writeHead(status, { 'Content-Type': 'application/json' })
        .end(JSON.stringify(value))
    try {
      let data = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        data += chunk
        if (data.length > 30000000) throw Error('문서가 너무 큽니다.')
      }
      const b = JSON.parse(data)
      if (b.action === 'setup') {
        setup(root, b.signature)
        return send({ ok: true })
      }
      flow ??= workflow(root, () => state(root), implement)
      const current = flow.snapshot()
      if (b.action === 'state') return send(current)
      if (b.action === 'pause') {
        flow.pause()
        return send(flow.snapshot())
      }
      if (flow.busy && b.action !== 'picture')
        throw Error('구현 중입니다. 현재 페이지가 끝날 때까지 기다려 주세요.')
      if (
        context.busy &&
        !['history', 'evidence', 'picture'].includes(b.action)
      )
        throw Error('실행이 끝날 때까지 기다려 주세요.')
      if (b.action === 'start') {
        if (b.execute !== true) throw Error('실행 동의가 필요합니다.')
        stopPreview()
        flow.start(b.revision).catch(() => {})
        return send(flow.snapshot())
      }
      if (b.action === 'create') {
        if (
          !/^[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*$/u.test(b.name) ||
          b.name.startsWith('_shared') ||
          b.name.split('/').includes('resources')
        )
          throw Error('경로를 확인하세요.')
        const file = safe(root, 'routes/' + b.name + '/page.md')
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, '', { flag: 'wx' })
        return send(flow.snapshot())
      }
      const n = current.nodes.find((n) => n.id === b.id)
      if (!n || n.rev !== b.rev || b.revision !== current.revision)
        throw Error('파일이 변경됐습니다. 새로고침 후 다시 시도하세요.')
      if (b.action === 'history') return send(history(root, n.id))
      if (b.action === 'evidence')
        return send({
          content: evidence(root, n.id, b.digest).toString('base64'),
        })
      if (b.action === 'attach') {
        if (
          !['design', 'plan', 'references'].includes(b.kind) ||
          typeof b.name !== 'string' ||
          !b.name ||
          /[/\\\x00-\x1f]/.test(b.name) ||
          b.name.startsWith('.') ||
          typeof b.content !== 'string' ||
          !/^([A-Za-z0-9+/]*)={0,2}$/.test(b.content)
        )
          throw Error('잘못된 파일입니다.')
        const bytes = Buffer.from(b.content, 'base64')
        if (!bytes.length || bytes.length > 20 * 1024 * 1024)
          throw Error('파일은 1바이트 이상 20MB 이하만 가능합니다.')
        const name = b.name.normalize('NFC').replace(/[^@\p{L}\p{N}._-]/gu, '_')
        const ref = './resources/' + randomBytes(4).toString('hex') + '-' + name
        const dest = safe(
          root,
          (dirname(n.file) === '.' ? '' : dirname(n.file) + '/') + ref.slice(2),
        )
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, bytes, { flag: 'wx' })
        return send({ ref })
      }
      if (b.action === 'patch')
        return send({ text: patch(b.text, b.key, b.value) })
      if (['save', 'check'].includes(b.action)) {
        const text = b.text.replace(
          /\r?\n/g,
          n.text.includes('\r\n') ? '\r\n' : '\n',
        )
        const doc = readDocument(
          text,
          n.file,
          n.id === 'project' ? undefined : current.nodes[0].settings,
        )
        if (n.id === 'project')
          for (const other of current.nodes.slice(1))
            doc.errors.push(
              ...readDocument(other.text, other.file, doc.settings).errors,
            )
        if (doc.errors.length) throw Error(doc.errors.join('\n'))
        if (b.action === 'check')
          return send({
            settings: doc.settings,
            errors: current.errors,
            changed: text !== n.text,
          })
        const dest = safe(root, n.file)
        const tmp = dest + '.' + randomBytes(8).toString('hex')
        writeFileSync(tmp, text, { flag: 'wx' })
        if (text !== n.text)
          event(root, n.id, {
            type: 'original',
            ...brief(root, current.nodes[0], n),
            revision: current.revision,
          })
        renameSync(tmp, dest)
        if (text !== n.text) {
          const next = state(root)
          const saved = next.nodes.find((p) => p.id === n.id)
          event(root, n.id, {
            type: 'saved',
            ...brief(root, next.nodes[0], saved),
            revision: next.revision,
          })
        }
        return send(flow.snapshot())
      }
      if (b.action === 'accept') {
        const report = analyze(root)
        if (report.errors.length || report.pending.length)
          throw Error('오류와 구현 대기를 먼저 해결하세요.')
        writeFileSync(
          safe(root, lockFile),
          JSON.stringify(report.lock, null, 2) + '\n',
        )
        return send(flow.snapshot())
      }
      if (!n.qa) throw Error('페이지를 선택하세요.')
      if (b.action === 'recordFeatures') {
        if (typeof b.enabled !== 'boolean') throw Error('잘못된 설정입니다.')
        return send({ enabled: recording(root, b.enabled) })
      }
      if (
        ['capture', 'run', 'feedback'].includes(b.action) &&
        (b.action === 'capture' || b.execute === true)
      )
        stopPreview()
      if (b.action === 'preview') {
        const path = n.fields.path[0]
        if (!n.qa.checks[1].pass || !/^\/(?!\/)[\p{L}\p{N}_~/-]*$/u.test(path))
          throw Error('실행할 수 있는 페이지를 선택하세요.')
        context.busy = true
        try {
          clearTimeout(expiry)
          live ??= await preview(root, current.nodes[0].settings.framework)
          expiry = setTimeout(stopPreview, 30 * 60 * 1000)
          return send({ url: 'http://127.0.0.1:' + live.port + path })
        } finally {
          context.busy = false
        }
      }
      if (b.action === 'run') {
        if (!b.execute) return send(runAgent(root, n.id))
        context.busy = true
        try {
          const result = await implement(root, n.id, current.revision)
          return send({
            question: result.problem || result.failures?.join(' · '),
          })
        } finally {
          context.busy = false
        }
      }
      const variant = b.variant || ''
      if (n.designs.length ? !n.designs.includes(variant) : variant !== '')
        throw Error('디자인을 선택하세요.')
      const selected = variant ? n.variants[n.designs.indexOf(variant)] : n.qa
      if (b.action === 'feedback') {
        const message = b.message
        if (
          typeof message !== 'string' ||
          !message.trim() ||
          message.length > 4000
        )
          throw Error('수정 내용을 1~4000자로 적어 주세요.')
        const shot = selected.capture
        if (!shot?.record || shot.record !== b.record)
          throw Error('최신 화면을 다시 캡처하세요.')
        const point = b.point ? { x: b.point.x, y: b.point.y } : null
        if (
          point &&
          (!Number.isInteger(point.x) ||
            !Number.isInteger(point.y) ||
            point.x < 0 ||
            point.y < 0 ||
            point.x >= shot.width ||
            point.y >= shot.height)
        )
          throw Error('화면 위치를 확인하세요.')
        const before = evidence(root, n.id, shot.actual)
        if (
          hash(before) !==
          hash(
            readFileSync(
              safe(root, '.intentframe/qa/' + selected.key + '.png'),
            ),
          )
        )
          throw Error('화면이 변경됐습니다.')
        const plans = b.additions ?? []
        if (!Array.isArray(plans) || plans.length > 5)
          throw Error('추가 기획서는 최대 5개입니다.')
        for (const file of plans) {
          if (
            typeof file?.name !== 'string' ||
            !/^[- @\p{L}\p{N}_.()]{1,60}\.(md|txt|json|csv)$/iu.test(
              file.name,
            ) ||
            typeof file.text !== 'string' ||
            !file.text.trim() ||
            file.text.length > 64000 ||
            file.text.includes('\0')
          )
            throw Error(
              '기획서는 파일당 64,000자 이하의 텍스트 파일을 사용하세요.',
            )
        }
        const additions = plans.map((file) => ({
          name: file.name,
          digest: archive(root, n.id, Buffer.from(file.text)),
        }))
        const request = event(root, n.id, {
          type: 'feedback',
          baseVersion: n.qa.key,
          additions,
          message,
          point,
          variant,
          before: shot.actual,
          capture: shot.record,
          width: shot.width,
          height: shot.height,
          revision: current.revision,
          ...brief(root, current.nodes[0], n),
          execute: b.execute === true,
        })
        if (b.execute !== true) return send({ state: current })
        context.busy = true
        try {
          const { key, width, height } = request
          let revision = current.revision
          if (b.updateBrief === true) {
            const lines = message
              .split(/\r?\n/)
              .filter((v) => v.trim())
              .map((v) => 'requirements = ' + v.trim())
            const refs = plans.map(
              (file) =>
                './resources/' +
                randomBytes(4).toString('hex') +
                '-' +
                file.name
                  .replace(/[^@\p{L}\p{N}._-]/gu, '_')
                  .replace(/\.[^.]+$/, (ext) => ext.toLowerCase()),
            )
            const newline = n.text.includes('\r\n') ? '\r\n' : '\n'
            const updated = [
              n.text,
              ...lines,
              ...refs.map((ref) => 'plan = ' + ref),
              '',
            ].join(newline)
            const doc = readDocument(updated, n.file, current.nodes[0].settings)
            if (doc.errors.length) throw Error(doc.errors.join(' · '))
            const dest = safe(root, n.file)
            if (hash(readFileSync(dest)) !== n.rev)
              throw Error('명세가 변경됐습니다.')
            for (const [i, ref] of refs.entries()) {
              const file = safe(root, dirname(n.file) + '/' + ref.slice(2))
              mkdirSync(dirname(file), { recursive: true })
              writeFileSync(file, plans[i].text, { flag: 'wx' })
            }
            const tmp = dest + '.' + randomBytes(8).toString('hex')
            writeFileSync(tmp, updated, { flag: 'wx' })
            event(root, n.id, {
              type: 'original',
              ...brief(root, current.nodes[0], n),
              revision,
            })
            renameSync(tmp, dest)
            const next = state(root)
            revision = next.revision
            const saved = next.nodes.find((x) => x.id === n.id)
            event(root, n.id, {
              type: 'saved',
              ...brief(root, next.nodes[0], saved),
              revision,
            })
          }
          const result = await implement(root, n.id, revision, {
            key,
            addedPlans: additions.map((a) => a.name),
            width,
            height,
            message,
            point,
            variant,
            before: shot.actual,
          })
          if (result.problem) throw Error(result.problem)
          event(root, n.id, {
            type: 'result',
            version: result.version,
            request: key,
            revision: result.revision,
            failures: result.failures,
          })
          return send({
            state: flow.snapshot(),
            warning: result.failures.join(' · '),
          })
        } catch (e) {
          event(root, n.id, {
            type: 'failure',
            request: request.key,
            reason: e.message,
          })
          return send({ state: flow.snapshot(), warning: e.message })
        } finally {
          context.busy = false
        }
      }
      if (b.action === 'picture') {
        const file = b.design
          ? n.designs.find((f) => f === b.design)
          : selected.capture && '.intentframe/qa/' + selected.key + '.png'
        if (!file) throw Error('이미지가 없습니다.')
        const path = safe(root, file)
        if (statSync(path).size > (b.design ? 20 : 64) * 1024 * 1024)
          throw Error('이미지 최대 20 MB')
        return send({
          url:
            'data:' +
            types[extname(file).toLowerCase()] +
            ';base64,' +
            readFileSync(path).toString('base64'),
        })
      }
      if (b.action === 'capture') {
        context.busy = true
        try {
          if (b.policy) testPolicy(root, n.id, variant, b.policy)
          const fresh = state(root)
          if (fresh.revision !== current.revision)
            throw Error('파일이 변경됐습니다.')
          await snapshotPage(
            root,
            fresh,
            fresh.nodes.find((x) => x.id === n.id),
            variant,
          )
        } finally {
          context.busy = false
        }
      } else if (b.action === 'review') {
        if (
          !selected.capture ||
          selected.capture.record !== b.record ||
          !Number.isInteger(b.index) ||
          !selected.checks.some((c) => c.index === b.index)
        )
          throw Error('먼저 캡처하세요.')
        const checked = new Set(selected.checked)
        if (b.pass === true) checked.add(b.index)
        else checked.delete(b.index)
        saveQA(root, selected, { checked: [...checked] })
        event(root, n.id, {
          type: 'review',
          variant,
          capture: selected.capture.record,
          criterion: selected.checks.find((c) => c.index === b.index).name,
          pass: b.pass === true,
        })
      } else throw Error('Unknown action')
      return send(flow.snapshot())
    } catch (e) {
      send({ error: e.message }, 400)
    }
  })
  server.once('close', stopPreview)
  return new Promise((ok, fail) =>
    server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)),
  )
}
