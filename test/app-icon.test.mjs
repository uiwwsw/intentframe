import { test } from 'node:test'
import { strictEqual, ok, throws } from 'node:assert'
import { appIcon } from '../src/app-icon.mjs'
import { inflateSync } from 'node:zlib'

test('appIcon generates valid PNG for 192 and 512', () => {
  ;[192, 512].forEach((size) => {
    const icon = appIcon(size)
    strictEqual(icon.length > 8, true, 'Icon should be a buffer')
    // Basic PNG signature check
    strictEqual(icon.readUInt32BE(0), 0x89504e47)
  })
})

test('appIcon rejects invalid sizes', () => {
  throws(() => appIcon(64), /Invalid size/)
  throws(() => appIcon(1024), /Invalid size/)
})

test('appIcon generates valid PNG IDAT', () => {
  const size = 192
  const icon = appIcon(size)
  // Find IDAT chunk
  let pos = 8
  let idat = null
  while (pos < icon.length) {
    const len = icon.readUInt32BE(pos)
    const type = icon.toString('utf8', pos + 4, pos + 8)
    if (type === 'IDAT') {
      idat = icon.slice(pos + 8, pos + 8 + len)
      break
    }
    pos += 12 + len
  }
  ok(idat, 'IDAT chunk not found')
  const decompressed = inflateSync(idat)
  strictEqual(
    decompressed.length,
    size * (size * 3 + 1),
    'Decompressed size mismatch',
  )
})
