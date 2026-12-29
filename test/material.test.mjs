import { test } from 'node:test'
import assert from 'node:assert/strict'
import { materialKind } from '../src/material.mjs'
test('시안 이름이나 배율을 포함하는 이미지만 비교 기준으로 사용', () => {
  for (const name of [
    'home_시안.png',
    'main-DESIGN.jpg',
    'mockup.WebP',
    'a@2x.png',
    '모바일디자인.jpeg',
  ])
    assert.equal(materialKind(name), 'design')
})
test('일반 이미지와 문서를 구분', () => {
  assert.equal(materialKind('요청.png'), 'requirements')
  assert.equal(materialKind('design.md'), 'plan')
  assert.equal(materialKind('notes.pdf'), 'plan')
})
