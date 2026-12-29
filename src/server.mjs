import { attachStore } from './store-server.mjs'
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
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
  ico: 'image/x-icon',
  txt: 'text/plain',
}

function content(file, source) {
  if (source && extname(file) === '.html') {
    // The managed vanilla runtime is already inlined here. Running it twice
    // would replace the isolated store when a template imports it as well.
    const html = readFileSync(file, 'utf8').replace(
      /<script\s+src=(["'])\/intentframe-loading\.js\1\s*>\s*<\/script>/gi,
      '',
    )
    const tag = '<script>' + source + '</script>'
    return Buffer.from(
      /<head[^>]*>/i.test(html)
        ? html.replace(/<head[^>]*>/i, (m) => m + tag)
        : tag + html,
    )
  }
  return readFileSync(file)
}
export async function serve(
  root,
  port,
  source,
  existing = false,
  assets = {},
  store,
) {
  const server = createServer((req, res) => {
    if (handleStore?.(req, res)) return
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    try {
      let name = decodeURIComponent(req.url.split('?')[0]).replace(
        /^\/|\/$/g,
        '',
      )
      if (
        existing &&
        /^(?:routes|resources|\.intentframe|node_modules)(?:\x2f|$)/.test(name)
      )
        throw Error()
      if (existing && !name) name = 'index.html'
      else if (existing && !extname(name)) {
        const path = safe(root, name)
        if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
          if (!req.url.split('?')[0].endsWith('/'))
            return res
              .writeHead(302, {
                Location:
                  '/' + name.split('/').map(encodeURIComponent).join('/') + '/',
              })
              .end()
          name += '/index.html'
        } else name += '.html'
      }
      if (
        existing &&
        ![
          '.html',
          '.webmanifest',
          '.js',
          '.mjs',
          '.css',
          '.png',
          '.jpg',
          '.jpeg',
          '.svg',
          '.webp',
          '.woff2',
          '.ico',
        ].includes(extname(name))
      )
        throw Error()
      if (!existing && Object.hasOwn(assets, name)) {
        const bytes = assets[name]
        res.writeHead(200, {
          'Content-Type': mime[extname(name).slice(1)],
          'Content-Length': bytes.length,
          'Cache-Control': 'no-store',
        })
        return res.end(req.method === 'HEAD' ? undefined : bytes)
      }
      let file = existing
        ? safe(root, name)
        : safe(root, 'src' + (name ? '/' + name : ''))
      if (!existing && statSync(file).isDirectory())
        file = safe(root, 'src/' + (name ? name + '/' : '') + 'index.html')
      if (!statSync(file).isFile()) throw Error()
      const data = content(file, source)
      res.writeHead(200, {
        'Content-Type':
          mime[extname(file).slice(1)] ?? 'application/octet-stream',
        'Content-Length': data.length,
        ...(!existing && source
          ? { 'Content-Security-Policy': "form-action 'self'" }
          : {}),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(req.method === 'GET' ? data : undefined)
    } catch {
      res.writeHead(404).end('Not found')
    }
  })
  const handleStore =
    store && !existing ? attachStore(server, store.root, store.testing) : null
  return new Promise((ok, fail) =>
    server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)),
  )
}

export function build(root, source, assets = {}) {
  const list = files(root, 'src')
  if (!list.length) throw Error('Empty src')
  if (
    Object.keys(assets).length &&
    existsSync(safe(root, 'src/intentframe-pwa'))
  )
    throw Error('Reserved PWA output directory')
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
  for (const [name, bytes] of Object.entries(assets)) {
    const path = safe(dist, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, bytes, { flag: 'wx' })
  }
  for (const file of list) {
    const target = join(dist, file.slice(4))
    mkdirSync(join(target, '..'), { recursive: true })
    if (source && extname(file) === '.html')
      writeFileSync(target, content(safe(root, file), source))
    else copyFileSync(safe(root, file), target)
  }
}
