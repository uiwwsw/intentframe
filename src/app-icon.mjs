import { deflateSync, crc32 } from 'node:zlib'

export function appIcon(size) {
  if (size !== 192 && size !== 512) {
    throw new Error('Invalid size')
  }

  const width = size
  const height = size
  const pixelData = Buffer.alloc(height * (width * 3 + 1))

  for (let y = 0; y < height; y++) {
    pixelData[y * (width * 3 + 1)] = 0 // Filter type
    for (let x = 0; x < width; x++) {
      const i = y * (width * 3 + 1) + 1 + x * 3
      // Indigo [75, 0, 130]
      let r = 75,
        g = 0,
        b = 130

      const centerX = width / 2
      const centerY = height / 2
      const dx = Math.abs(x - centerX)
      const dy = Math.abs(y - centerY)

      // Turquoise dot
      if (Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2) < size * 0.05) {
        r = 64
        g = 224
        b = 208
      }
      // White brackets
      else if (
        (dx > size * 0.15 && dx < size * 0.2 && dy < size * 0.25) ||
        (dy > size * 0.2 &&
          dy < size * 0.25 &&
          dx > size * 0.08 &&
          dx < size * 0.2)
      ) {
        r = 255
        g = 255
        b = 255
      }

      pixelData[i] = r
      pixelData[i + 1] = g
      pixelData[i + 2] = b
    }
  }

  const idatContent = deflateSync(pixelData)

  function createChunk(type, data) {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const typeBuf = Buffer.from(type)
    const crc = crc32(Buffer.concat([typeBuf, data]))
    const crcBuf = Buffer.alloc(4)
    crcBuf.writeUInt32BE(crc, 0)
    return Buffer.concat([len, typeBuf, data, crcBuf])
  }

  const ihdrData = Buffer.alloc(13)
  ihdrData.writeUInt32BE(width, 0)
  ihdrData.writeUInt32BE(height, 4)
  ihdrData[8] = 8 // Bit depth
  ihdrData[9] = 2 // Color type
  ihdrData[10] = 0 // Compression
  ihdrData[11] = 0 // Filter
  ihdrData[12] = 0 // Interlace

  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ])
  const chunks = [
    createChunk('IHDR', ihdrData),
    createChunk('IDAT', idatContent),
    createChunk('IEND', Buffer.alloc(0)),
  ]

  return Buffer.concat([signature, ...chunks])
}
