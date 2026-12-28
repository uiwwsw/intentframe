import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scene, updateLayout } from '../src/scene.mjs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rmSync, mkdtempSync } from 'node:fs'
test('지도 좌표와 중복 버튼 수동 연결을 독립적으로 저장한다', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'if-map-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const nodes = [
    { id: 'project', fields: {}, settings: {} },
    {
      id: 'p',
      fields: { path: ['/'] },
      dependencies: [],
      designs: [],
      variants: [],
      qa: {
        checks: [null, { pass: true }],
        capture: {
          record: 'img1',
          lifecycle: {
            elements: [
              { tag: 'button', label: '로그인' },
              { tag: 'button', label: '로그인' },
            ],
          },
        },
      },
      verification: { items: [{ id: 'r', version: 1, text: '로그인 클릭' }] },
    },
  ]
  let s = scene(root, nodes)
  const change = (data) => {
    s = updateLayout(
      root,
      { scene: s, nodes },
      { key: s.key, page: 'p', ...data },
    )
  }
  const old = s.key
  change({ op: 'position', point: { x: -100, y: 200 } })
  assert.deepEqual(scene(root, nodes).pages[0].pos, { x: -100, y: 200 })
  assert.throws(() => change({ op: 'arrange', key: old }))
  assert.throws(() => change({ op: 'position', point: { x: Infinity, y: 4 } }))
  const view = s.pages[0].views[0]
  assert.equal(view.items[0].element, null)
  const link = {
    op: 'link',
    item: 'r',
    version: 1,
    record: 'img1',
    variant: '',
    element: view.elements[1].key,
  }
  change(link)
  change({ op: 'arrange' })
  assert.equal(s.pages[0].views[0].items[0].element, link.element)
  assert.equal(s.pages[0].pos, null)
  change({ ...link, element: 'auto' })
  assert.equal(s.pages[0].views[0].items[0].manual, false)
})

test('한 시안에 연결한 조건은 다른 시안과 개정된 요구사항에 잘못 옮겨가지 않는다', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'if-map-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const page = {
    id: 'routes',
    qa: { checks: [{}, { pass: true }] },
    fields: { path: ['/'] },
    designs: ['mobile.png', 'wide.png'],
    variants: ['A', 'B'].map((record) => ({
      capture: {
        record,
        lifecycle: { elements: [{ tag: 'button', label: '예약' }] },
      },
    })),
    verification: {
      items: [{ id: 'item', text: '좌석을 선택한다', version: 1 }],
    },
  }
  const nodes = [
    { id: 'project', fields: { policy: ['공통 규칙'] }, settings: {} },
    page,
  ]
  const current = { nodes, scene: scene(root, nodes) }
  assert.deepEqual(current.scene.policies, ['공통 규칙'])
  const element = current.scene.pages[0].views[0].elements[0].key
  const link = {
    op: 'link',
    key: current.scene.key,
    page: 'routes',
    item: 'item',
    element,
    version: 1,
    variant: 'mobile.png',
    record: 'A',
  }
  for (const bad of [{ version: 2 }, { element: 'fake' }, { record: 'B' }])
    assert.throws(() => updateLayout(root, current, { ...link, ...bad }))
  const next = updateLayout(root, current, link)
  assert.deepEqual(
    next.pages[0].views.map((v) => v.items[0].element),
    [element, null],
  )
  page.variants[0].capture.lifecycle.elements[0].label = '다른 버튼'
  assert.ok(scene(root, nodes).pages[0].views[0].items[0].detached)
  page.verification.items[0].version++
  assert.equal(scene(root, nodes).pages[0].views[0].items[0].manual, false)
})
