import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  cpSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from '../src/guard.mjs'
import { event, history } from '../src/history.mjs'
import { records, publishRecord } from '../src/records.mjs'

test('event publishes verification via publishRecord', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  event(dir, 'routes', {
    type: 'verification',
    summary: {
      items: [
        {
          id: 'REQ-123456789abc',
          version: 3,
          status: 'pass',
          text: 'SECRET_MESSAGE',
        },
      ],
      status: 'pass',
    },
    at: new Date().toISOString(),
  })
  const recDir = join(dir, '.intentframe/records', hash('routes'))
  const files = readdirSync(recDir).filter((f) => f.endsWith('.md'))
  assert.equal(files.length, 1)
  const content = readFileSync(join(recDir, files[0]), 'utf8')
  assert.ok(content.includes('verification'))
  assert.ok(!content.includes('SECRET_MESSAGE'))
  assert.ok(!content.includes('text:'))
  assert.ok(!content.includes('message:'))
  assert.ok(!content.includes('secret'))
  assert.ok(!content.includes('token'))
  assert.ok(!content.includes('@'))
  assert.ok(!content.includes('note:'))
})

test('records reads shared projection, not history', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  event(dir, 'routes', {
    type: 'verification',
    summary: { status: 'pass' },
    at: new Date().toISOString(),
  })
  event(dir, 'routes', { type: 'start', at: new Date().toISOString() })
  assert.equal(history(dir, 'routes').length, 2)
  const recs = records(dir, 'routes')
  assert.equal(recs.length, 2)
  assert.ok(recs.some((r) => r.type === 'verification'))
  assert.ok(recs.some((r) => r.type === 'start'))
})

test('skill-approval not shared', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  publishRecord(dir, {
    type: 'skill-approval',
    key: 'k1',
    id: 'routes',
    at: new Date().toISOString(),
  })
  assert.equal(records(dir, 'routes').length, 0)
})

test('records isolated from history temp copy', (t) => {
  const src = mkdtempSync(join(tmpdir(), 'intent-src-'))
  const dst = mkdtempSync(join(tmpdir(), 'intent-dst-'))
  t.after(() => {
    rmSync(src, { recursive: true, force: true })
    rmSync(dst, { recursive: true, force: true })
  })
  event(src, 'routes', {
    type: 'verification',
    summary: { status: 'pass' },
    at: new Date().toISOString(),
  })
  event(src, 'routes', { type: 'qa-case', at: new Date().toISOString() })
  const srcRecDir = join(src, '.intentframe/records', hash('routes'))
  const dstRecDir = join(dst, '.intentframe/records', hash('routes'))
  mkdirSync(dstRecDir, { recursive: true })
  for (const f of readdirSync(srcRecDir))
    cpSync(join(srcRecDir, f), join(dstRecDir, f))
  const recs = records(dst, 'routes')
  assert.equal(recs.length, 2)
  assert.ok(recs.some((r) => r.type === 'verification'))
  assert.ok(recs.some((r) => r.type === 'qa-case'))
  assert.equal(history(dst, 'routes').length, 0)
})
