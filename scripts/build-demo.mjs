import {
  copyFileSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  lstatSync,
} from 'node:fs'
import { basename } from 'node:path'
import assert from 'node:assert/strict'

// Only public, browser-safe fixtures and pure Studio modules belong here.
const dir = 'site-dist'
const publicFiles = [
  'demo/index.html',
  'demo/style.css',
  'demo/main.mjs',
  'demo/session.mjs',
  'demo/icon.svg',
  'src/reverse.mjs',
  'src/refine.mjs',
  'src/map-ui.mjs',
  'src/geometry.mjs',
  'src/map-input.mjs',
  'src/map.css',
  'src/verdict.mjs',
]
const generated = ['robots.txt', 'sitemap.xml']
const allowed = new Set([...publicFiles.map((f) => basename(f)), ...generated])
mkdirSync(dir, { recursive: true })
assert.ok(lstatSync(dir).isDirectory())
for (const f of readdirSync(dir)) {
  assert.ok(
    allowed.has(f) && lstatSync(dir + '/' + f).isFile(),
    'Unexpected demo output ' + f,
  )
}
for (const file of publicFiles) copyFileSync(file, dir + '/' + basename(file))
const url = JSON.parse(readFileSync('package.json')).homepage
assert.ok(
  readFileSync(dir + '/index.html', 'utf8').includes(
    'rel="canonical" href="' + url + '"',
  ),
)
writeFileSync(
  dir + '/robots.txt',
  'User-agent: *\nAllow: /\nSitemap: ' + url + 'sitemap.xml\n',
)
writeFileSync(
  dir + '/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
    url +
    '</loc></url></urlset>\n',
)
console.log('Built ' + allowed.size + ' public files in ' + dir)
