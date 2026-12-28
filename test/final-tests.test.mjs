import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { planSteps, testPolicy } from '../src/final-tests.mjs'

describe('planSteps', () => {
  let root
  beforeEach(() => {
    root = mkdtempSync(tmpdir() + '/intentframe-')
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('시나리오 없으면 issues.length>0 검사', () => {
    writeFileSync(root + '/plan.md', '# 기획서')
    const r = planSteps(root, [{ key: 'plan', file: 'plan.md' }])
    assert.ok(r.issues.length > 0)
  })

  it('URL 없으면 issues.length>0 검사', () => {
    const r = planSteps(root, [])
    assert.ok(r.issues.length > 0)
  })

  it('기획서 한글 문장 + 화살표 파싱', () => {
    writeFileSync(root + '/plan.md', '- "A" 버튼을 누르면 "B"가 표시된다')
    const r = planSteps(root, [{ key: 'plan', file: 'plan.md' }])
    assert.equal(r.scenarios.length, 1)
    assert.equal(r.scenarios[0], 'A → B')
  })

  it('URL', () => {
    assert.ok(
      planSteps(root, [{ key: 'plan', url: 'https://example.com' }]).issues
        .length,
    )
  })
})

describe('testPolicy', () => {
  let root
  beforeEach(() => {
    root = mkdtempSync(tmpdir() + '/intentframe-')
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('시안 없을 때 픽셀 거부', () => {
    assert.throws(() => {
      testPolicy(root, 'routes', '', { pixels: true })
    }, /디자인 이미지가 필요합니다/)
  })

  it('시안별 설정 분리 저장', () => {
    const r1 = testPolicy(root, 'routes', 'one.png', { monkey: true })
    assert.deepEqual(testPolicy(root, 'routes', 'one.png'), r1)
    const r2 = testPolicy(root, 'routes', 'two.png')
    assert.equal(r1.monkey, true)
    assert.equal(r2.monkey, undefined)
  })
})
