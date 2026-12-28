import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectRequirements } from '../src/requirements.mjs'

it('collects requirements without losing plan evidence', (t) => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'if-req-'))
  t.after(() => rmSync(tmpDir, { recursive: true, force: true }))
  const planFile = join(tmpDir, 'plan.txt')
  writeFileSync(planFile, '# Plan\n- Requirement 1\n- Requirement 2\n')

  const root = tmpDir
  const project = { resources: [] }
  const node = {
    id: 'test-node',
    file: 'node.md',
    fields: {
      requirements: ['User Req 1'],
      acceptance: ['Acc Req 1'],
      scenario: ['Scenario 1'],
    },
    resources: [
      { key: 'design', file: 'design.png' },
      { key: 'plan', file: 'plan.txt' },
    ],
    settings: { lifecycleTest: true },
  }

  const reqs = collectRequirements(root, project, node)
  // User 1, Acc 1, Scenario 1, Design 1, Plan 2, Policy 1 = 7
  assert.equal(reqs.length, 7)
  assert.deepEqual(collectRequirements(root, project, node), reqs)
  node.resources.push({ key: 'plan', url: 'https://example.org/brief' })
  assert.equal(collectRequirements(root, project, node).length, 8)
})
