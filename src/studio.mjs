import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import {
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
import { progress, saveQA, capture } from './qa.mjs'
import { usage, runAgent } from './agent.mjs'
import { workflow } from './flow.mjs'
import { html } from './ui.mjs'

const types = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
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
      qa,
      variants,
    }
  })
  return {
    nodes,
    errors: report.errors,
    mismatches: report.mismatches,
    pending: report.pending,
    drift: report.drift,
    usage: usage(root),
    revision: hash(JSON.stringify(report.lock)),
  }
}
export function studio(root, port, compose = false) {
  const flow = workflow(root, () => state(root))
  const nonce = randomBytes(24).toString('hex')
  let busy = false
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'nonce-" +
        nonce +
        "'; connect-src 'self'; img-src 'self' data: blob:",
    )
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return res.writeHead(403).end()
    if (req.method === 'GET' && req.url === '/')
      return res
        .writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
        .end(html(nonce, compose))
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
      const current = flow.snapshot()
      if (b.action === 'state') return send(current)
      if (b.action === 'pause') {
        flow.pause()
        return send(flow.snapshot())
      }
      if (flow.busy && b.action !== 'picture')
        throw Error('구현 중입니다. 현재 페이지가 끝날 때까지 기다려 주세요.')
      if (busy) throw Error('캡처 진행 중입니다.')
      if (b.action === 'start') {
        if (b.execute !== true) throw Error('실행 동의가 필요합니다.')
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
        renameSync(tmp, dest)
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
      if (b.action === 'run')
        return send(runAgent(root, n.id, { execute: b.execute === true }))
      if (n.designs.length) {
        const variant = n.variants[n.designs.indexOf(b.variant)]
        if (!variant) throw Error('디자인을 선택하세요.')
        n.qa = variant
      }
      if (b.action === 'picture') {
        const file = b.design
          ? n.designs.find((f) => f === b.design)
          : n.qa.capture && '.intentframe/qa/' + n.qa.key + '.png'
        if (!file) throw Error('이미지가 없습니다.')
        const path = safe(root, file)
        if (statSync(path).size > 20 * 1024 * 1024)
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
        if (!n.qa.checks[1].pass) throw Error('구현 파일을 먼저 생성하세요.')
        const path = n.fields.path[0]
        busy = true
        try {
          const image = await capture(
            root,
            current.nodes[0].settings.framework,
            path,
            b.width,
            b.height,
          )
          if (state(root).revision !== current.revision)
            throw Error('캡처 중 파일 변경')
          saveQA(
            root,
            n.qa,
            {
              checked: [],
              capture: {
                width: b.width,
                height: b.height,
                at: new Date().toISOString(),
              },
            },
            image,
          )
        } finally {
          busy = false
        }
      } else if (b.action === 'review') {
        if (
          !n.qa.capture ||
          !Number.isInteger(b.index) ||
          !n.qa.checks.some((c) => c.index === b.index)
        )
          throw Error('먼저 캡처하세요.')
        const checked = new Set(n.qa.checked)
        if (b.pass === true) checked.add(b.index)
        else checked.delete(b.index)
        saveQA(root, n.qa, { checked: [...checked] })
      } else throw Error('Unknown action')
      return send(flow.snapshot())
    } catch (e) {
      send({ error: e.message }, 400)
    }
  })
  return new Promise((ok, fail) =>
    server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)),
  )
}
