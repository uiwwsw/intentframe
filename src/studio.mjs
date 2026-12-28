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
    const designs = [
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
    return {
      ...n,
      text,
      rev: hash(text),
      designs,
      qa: page ? progress(root, report, n) : null,
    }
  })
  return {
    nodes,
    errors: report.errors,
    pending: report.pending,
    drift: report.drift,
    usage: usage(root),
    revision: hash(JSON.stringify(report.lock)),
  }
}
export function studio(root, port) {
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
        .end(html(nonce))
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
        if (data.length > 1000000) throw Error('문서가 너무 큽니다.')
      }
      const b = JSON.parse(data)
      const current = state(root)
      if (b.action === 'state') return send(current)
      if (busy) throw Error('캡처 진행 중입니다.')
      if (b.action === 'create') {
        if (
          !/^[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*$/u.test(b.name) ||
          b.name.startsWith('_shared') ||
          b.name.split('/').includes('resources')
        )
          throw Error('경로를 확인하세요.')
        const file = safe(root, 'routes/' + b.name + '/page.md')
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, '# ' + b.name + '\n', { flag: 'wx' })
        return send(state(root))
      }
      const n = current.nodes.find((n) => n.id === b.id)
      if (!n || n.rev !== b.rev || b.revision !== current.revision)
        throw Error('파일이 변경됐습니다. 새로고침 후 다시 시도하세요.')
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
        return send(state(root))
      }
      if (b.action === 'accept') {
        const report = analyze(root)
        if (report.errors.length || report.pending.length)
          throw Error('오류와 구현 대기를 먼저 해결하세요.')
        writeFileSync(
          safe(root, lockFile),
          JSON.stringify(report.lock, null, 2) + '\n',
        )
        return send(state(root))
      }
      if (!n.qa) throw Error('페이지를 선택하세요.')
      if (b.action === 'run')
        return send(runAgent(root, n.id, { execute: b.execute === true }))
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
      return send(state(root))
    } catch (e) {
      send({ error: e.message }, 400)
    }
  })
  return new Promise((ok, fail) =>
    server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)),
  )
}
