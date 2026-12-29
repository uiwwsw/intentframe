import { revision } from '../demo/session.mjs'
import { withOutline } from '../src/outline.mjs'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  unlinkSync,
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
  'docs/studio.webp',
  'demo/style.css',
  'demo/demo-sans.woff2',
  'demo/demo-sans-LICENSE.txt',
  'demo/main.mjs',
  'demo/shop.mjs',
  'demo/session.mjs',
  'demo/icon.svg',
  'demo/pepperoni.jpg',
  'demo/margherita.jpg',
  'demo/slice.svg',
  'src/tree-model.mjs',
  'src/version-view.mjs',
  'src/version-diff.mjs',
  'src/verdict.mjs',
]
const generated = ['briefs.mjs', 'robots.txt', 'sitemap.xml']
const allowed = new Set([...publicFiles.map((f) => basename(f)), ...generated])
mkdirSync(dir, { recursive: true })
assert.ok(lstatSync(dir).isDirectory())
// Retire only unchanged copies produced by the previous demo build.
const oldFiles = new Set([
  'map.css',
  'reverse.mjs',
  'refine.mjs',
  'map-ui.mjs',
  'geometry.mjs',
  'map-input.mjs',
])
for (const f of readdirSync(dir)) {
  const path = dir + '/' + f
  if (
    oldFiles.has(f) &&
    lstatSync(path).isFile() &&
    readFileSync(path).equals(readFileSync('src/' + f))
  ) {
    unlinkSync(path)
    continue
  }
  assert.ok(
    allowed.has(f) && lstatSync(dir + '/' + f).isFile(),
    'Unexpected demo output ' + f,
  )
}
for (const file of publicFiles) copyFileSync(file, dir + '/' + basename(file))
// Use the Studio serializer without exposing filesystem or Node APIs to browsers.
function outline(items) {
  return items.map(({ id, text, expected, children }) => ({
    key: createHash('sha256')
      .update('pizza/' + id)
      .digest('hex')
      .slice(0, 36),
    statement: text,
    expected,
    children: outline(children),
  }))
}
const requests = []
const briefs = [1, 2, 3].map((number) => {
  const { request, items } = revision(number)
  requests.push(request)
  const original = requests.join('\n\n')
  const markdown = withOutline(
    '<!-- intentframe:request -->\n' +
      original +
      '\n<!-- /intentframe:request -->',
    {
      title: '피자 주문',
      path: '/',
      plan: 'example',
      sources: [],
      items: outline(items),
    },
  )
  return { original, markdown }
})
writeFileSync(
  dir + '/briefs.mjs',
  'export const briefs=' + JSON.stringify(briefs) + '\n',
)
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
