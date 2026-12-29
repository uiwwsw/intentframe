import assert from 'node:assert/strict'
import test, { describe } from 'node:test'
import { requestImage, imageLine } from '../src/request-image.mjs'

describe('requestImage', () => {
  const passCases = [
    { ref: { key: 'requirements', file: 'test.png' }, name: 'png' },
    { ref: { key: 'requirements', file: 'test.jpg' }, name: 'jpg' },
    { ref: { key: 'requirements', file: 'test.jpeg' }, name: 'jpeg' },
    { ref: { key: 'requirements', file: 'test.webp' }, name: 'webp' },
    { ref: { key: 'requirements', file: 'test.PNG' }, name: '대소문자 PNG' },
  ]
  passCases.forEach(({ ref, name }) => {
    test(`정상 케이스: ${name}`, () =>
      assert.strictEqual(requestImage(ref), true))
  })

  const failCases = [
    {
      ref: { key: 'other', file: 'test.png' },
      name: 'key가 requirements가 아님',
    },
    {
      ref: { key: 'requirements', file: 'test.gif' },
      name: '지원하지 않는 확장자',
    },
    {
      ref: { key: 'requirements', file: 'https://example.com/test.png' },
      name: 'URL 포함',
    },
    { ref: null, name: 'null' },
    { ref: { file: 'test.png' }, name: 'key 없음' },
    { ref: { key: 'requirements' }, name: 'file 없음' },
  ]
  failCases.forEach(({ ref, name }) => {
    test(`예외 케이스: ${name}`, () =>
      assert.strictEqual(requestImage(ref), false))
  })
})
test('요청 이미지는 상대 경로로만 기록한다', () => {
  for (const file of [
    './resources/abcdef12-한글.png',
    './resources/12345678-a@2x.JPG',
  ])
    assert.equal(imageLine(file), 'requirements = ![요청 이미지](' + file + ')')
  for (const file of [
    '../foo.png',
    './resources/abcdef12-x()a.png',
    './resources/abcdef12-.webp',
    './resources/abcdef12-a\n.png',
    './resources/ABCDEF12-a.png',
  ])
    assert.throws(() => imageLine(file))
})
