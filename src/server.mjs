import { createServer } from 'node:http'
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  statSync,
  existsSync,
  copyFileSync,
  rmSync,
} from 'node:fs'
import { extname, join } from 'node:path'
import { safe, files } from './guard.mjs'

const mime = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
  ico: 'image/x-icon',
  txt: 'text/plain',
}

export async function serve(root, port) {
  const server = createServer((req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    try {
      let name = decodeURIComponent(req.url.split('?')[0]).replace(
        /^\/|\/$/g,
        '',
      )
      let file = safe(root, 'src' + (name ? '/' + name : ''))
      if (statSync(file).isDirectory())
        file = safe(root, 'src/' + (name ? name + '/' : '') + 'index.html')
      if (!statSync(file).isFile()) throw Error()
      const data = readFileSync(file)
      res.writeHead(200, {
        'Content-Type':
          mime[extname(file).slice(1)] ?? 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(req.method === 'GET' ? data : undefined)
    } catch {
      res.writeHead(404).end('Not found')
    }
  })
  return new Promise((ok, fail) =>
    server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)),
  )
}

export function build(root) {
  const list = files(root, 'src')
  if (!list.length) throw Error('Empty src')
  const dist = safe(root, 'dist')
  const marker = safe(root, 'dist/intentframe-output.json')
  if (list.includes('src/intentframe-output.json'))
    throw Error('Reserved output filename')
  if (existsSync(dist)) {
    if (
      !existsSync(marker) ||
      readFileSync(marker, 'utf8') !== '{"intentframe":1}'
    )
      throw Error('Unmanaged dist')
    rmSync(dist, { recursive: true })
  }
  mkdirSync(dist)
  writeFileSync(marker, '{"intentframe":1}')
  for (const file of list) {
    const target = join(dist, file.slice(4))
    mkdirSync(join(target, '..'), { recursive: true })
    copyFileSync(safe(root, file), target)
  }
}
