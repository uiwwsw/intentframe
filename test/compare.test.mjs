import test from 'node:test'
import assert from 'node:assert/strict'
import { comparePixels } from '../src/compare.mjs'

test('identical pixels - all channels match', () => {
  const expected = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128]) // 2 pixels
  const actual = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128])
  const result = comparePixels(expected, actual)
  assert.deepEqual(result, { changed: 0, total: 2, exact: true })
})

test('alpha channel difference counts as changed pixel', () => {
  const expected = new Uint8ClampedArray([255, 0, 0, 255]) // 1 pixel, opaque red
  const actual = new Uint8ClampedArray([255, 0, 0, 128]) // 1 pixel, semi-transparent red
  const result = comparePixels(expected, actual)
  assert.deepEqual(result, { changed: 1, total: 1, exact: false })
})

test('multiple channels with one pixel different', () => {
  const expected = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) // 2 pixels
  const actual = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128]) // alpha changed in second pixel
  const result = comparePixels(expected, actual)
  assert.deepEqual(result, { changed: 1, total: 2, exact: false })
})

test('mismatched array sizes throws error', () => {
  const expected = new Uint8ClampedArray([255, 0, 0, 255])
  const actual = new Uint8ClampedArray([255, 0, 0]) // Different length
  assert.throws(() => comparePixels(expected, actual), /same length/)
})
