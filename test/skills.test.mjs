import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  validateSkill,
  registry,
  approveSkill,
  choose,
} from '../src/skills.mjs'

const page = {
  id: 'routes',
  verification: { items: [{ id: 'A', text: '주문' }] },
}
const framework = 'vanilla'

function makeRoot() {
  return mkdtempSync(join(process.env.SCRATCH_DIR || tmpdir(), 'skills-'))
}

function cleanup(root) {
  rmSync(root, { recursive: true, force: true })
}

describe('skills - validateSkill', () => {
  test('valid skill object passes', () => {
    const data = {
      id: 'order-check',
      purpose: '주문 검증',
      source: '사용자',
      instructions: '주문이 유효한지 확인',
      framework: 'vanilla',
      scope: 'explicit',
      match: 'A',
      rules: [{ kind: 'manual', title: '수동 확인' }],
      critical: false,
    }
    const result = validateSkill(data)
    assert.equal(result.id, 'order-check')
    assert.equal(result.purpose, '주문 검증')
    assert.equal(result.framework, 'vanilla')
    assert.equal(result.scope, 'explicit')
    assert.equal(result.match, 'A')
    assert.equal(result.rules.length, 1)
    assert.equal(result.critical, false)
  })

  test('invalid id rejected', () => {
    assert.throws(
      () => validateSkill({ ...valid(), id: 'Invalid' }),
      /규칙 ID는 소문자로 시작/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), id: '' }),
      /규칙 ID는 소문자로 시작/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), id: 'a'.repeat(50) }),
      /규칙 ID는 소문자로 시작/,
    )
  })

  test('invalid purpose/source/instructions rejected', () => {
    assert.throws(
      () => validateSkill({ ...valid(), purpose: '' }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), purpose: 'a'.repeat(300) }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), source: '' }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), instructions: '' }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () => validateSkill({ ...valid(), instructions: 'a'.repeat(1100) }),
      /필수 문구와 입력 길이/,
    )
  })

  test('invalid scope rejected', () => {
    assert.throws(
      () => validateSkill({ ...valid(), scope: 'invalid' }),
      /구현 규칙 형식을 확인하세요/,
    )
  })

  test('invalid framework rejected', () => {
    assert.throws(
      () => validateSkill({ ...valid(), framework: 'vue' }),
      /구현 규칙 형식을 확인하세요/,
    )
  })

  test('rules validation', () => {
    assert.throws(
      () => validateSkill({ ...valid(), rules: [] }),
      /구현 규칙 형식을 확인하세요/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: new Array(13).fill({ kind: 'manual', title: 't' }),
        }),
      /구현 규칙 형식을 확인하세요/,
    )
    assert.throws(
      () =>
        validateSkill({ ...valid(), rules: [{ kind: 'invalid', title: 't' }] }),
      /구현 규칙 형식을 확인하세요/,
    )
    assert.throws(
      () =>
        validateSkill({ ...valid(), rules: [{ kind: 'manual', title: '' }] }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'manual', title: 'a'.repeat(250) }],
        }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'manual', title: 't\n' }],
        }),
      /필수 문구와 입력 길이/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'files', title: 't', value: '/absolute' }],
        }),
      /파일 범위는 프로젝트 상대 경로/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'files', title: 't', value: '../outside' }],
        }),
      /파일 범위는 프로젝트 상대 경로/,
    )
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'contains', title: 't', value: '' }],
        }),
      /필수 문구와 입력 길이/,
    )
  })

  test('duplicate rule titles rejected', () => {
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [
            { kind: 'manual', title: '동일' },
            { kind: 'manual', title: '동일' },
          ],
        }),
      /검사 이름이 중복됩니다/,
    )
  })

  test('browser steps validated', () => {
    assert.throws(
      () =>
        validateSkill({
          ...valid(),
          rules: [{ kind: 'browser', title: '브라우저', steps: ['invalid'] }],
        }),
      /지원되는 브라우저 검사 단계를 입력하세요/,
    )
  })

  function valid() {
    return {
      id: 'test',
      purpose: '목적',
      source: '출처',
      instructions: '지시사항',
      framework: 'vanilla',
      scope: 'explicit',
      match: 'A',
      rules: [{ kind: 'manual', title: '수동' }],
    }
  }
})

describe('skills - approveSkill', () => {
  let root

  beforeEach(() => {
    root = makeRoot()
  })
  afterEach(() => {
    cleanup(root)
  })

  test('approval required', () => {
    assert.throws(
      () =>
        approveSkill(
          root,
          { approve: false, skill: validSkill(), previous: 0 },
          page,
          framework,
        ),
      /규칙 승인이 필요합니다/,
    )
  })

  test('version increments on update', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    const reg = registry(root)
    assert.equal(reg[0].version, 1)

    skill.title = 'updated'
    approveSkill(root, { approve: true, skill, previous: 1 }, page, framework)
    const reg2 = registry(root)
    assert.equal(reg2[0].version, 2)
  })

  test('duplicate version rejected', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    // manually create v2.md with different content, then try to approve (which will try to create v2)
    const v2file = join(root, '.intentframe/skills/order-check/v2.md')
    writeFileSync(v2file, 'different content')
    assert.throws(() => {
      approveSkill(
        root,
        {
          approve: true,
          skill: { ...skill, purpose: 'other purpose' },
          previous: 1,
        },
        page,
        framework,
      )
    }, /같은 버전의 다른 규칙이 있습니다/)
  })

  test('version mismatch rejected', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    // wrong previous version
    assert.throws(
      () =>
        approveSkill(
          root,
          { approve: true, skill, previous: 0 },
          page,
          framework,
        ),
      /규칙 버전이 변경되었습니다/,
    )
  })

  test('explicit scope requires match item without skill', () => {
    const skill = { ...validSkill(), scope: 'explicit', match: 'B' } // B doesn't exist
    assert.throws(
      () =>
        approveSkill(
          root,
          { approve: true, skill, previous: 0 },
          page,
          framework,
        ),
      /적용할 요구사항을 선택하세요/,
    )
  })

  test('framework mismatch rejected', () => {
    const skill = { ...validSkill(), framework: 'react' }
    assert.throws(
      () =>
        approveSkill(
          root,
          { approve: true, skill, previous: 0 },
          page,
          'vanilla',
        ),
      /프로젝트 프레임워크와 일치하지 않습니다/,
    )
  })

  test('disable skill works', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    const disabled = approveSkill(
      root,
      { approve: true, disable: true, skill: { id: skill.id }, previous: 1 },
      page,
      framework,
    )
    assert.equal(disabled.disabled, true)
    const reg = registry(root)
    assert.equal(reg[0].disabled, true)
  })

  test('disabled skill excluded from registry active list', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    approveSkill(
      root,
      { approve: true, disable: true, skill: { id: skill.id }, previous: 1 },
      page,
      framework,
    )
    const reg = registry(root)
    // disabled skills still in registry but marked disabled
    assert.equal(reg[0].disabled, true)
    assert.equal(reg[0].id, skill.id)
  })

  test('invalid path rejected', () => {
    const skill = {
      ...validSkill(),
      rules: [{ kind: 'files', title: '파일', value: '/abs' }],
    }
    assert.throws(
      () =>
        approveSkill(
          root,
          { approve: true, skill, previous: 0 },
          page,
          framework,
        ),
      /파일 범위는 프로젝트 상대 경로/,
    )
  })

  test('corrupt skill file rejected', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    // corrupt the skill.md file
    const file = join(root, '.intentframe/skills/order-check/skill.md')
    writeFileSync(file, 'corrupted')
    assert.throws(() => registry(root), /승인된 규칙과 skill.md가 다릅니다/)
  })

  test('ledger integrity checked', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    // corrupt ledger with malformed JSON
    const ledger = join(root, '.intentframe/qa/approved-skills.json')
    writeFileSync(ledger, '{bad json}')
    assert.throws(() => registry(root), /Expected/)
  })

  test('skill.md must match approved', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    // corrupt skill.md
    const file = join(root, '.intentframe/skills/order-check/skill.md')
    writeFileSync(file, 'mismatch')
    assert.throws(() => registry(root), /승인된 규칙과 skill.md가 다릅니다/)
  })

  test('registry limit 60', () => {
    for (let i = 0; i < 60; i++) {
      approveSkill(
        root,
        {
          approve: true,
          skill: { ...validSkill(), id: `skill-${i}` },
          previous: 0,
        },
        page,
        framework,
      )
    }
    // 61st skill should fail with registry limit
    assert.throws(
      () =>
        approveSkill(
          root,
          {
            approve: true,
            skill: { ...validSkill(), id: 'skill-60' },
            previous: 0,
          },
          page,
          framework,
        ),
      /등록 한도 초과|구현 규칙 형식을 확인하세요/,
    )
  })

  test('existing records checked after disable', () => {
    const skill = validSkill()
    approveSkill(root, { approve: true, skill, previous: 0 }, page, framework)
    const reg1 = registry(root)
    assert.equal(reg1[0].disabled, undefined)

    // disable
    approveSkill(
      root,
      { approve: true, disable: true, skill: { id: skill.id }, previous: 1 },
      page,
      framework,
    )
    const reg2 = registry(root)
    assert.equal(reg2[0].disabled, true)

    // existing skill record should still be readable
    const skillFile = join(root, '.intentframe/skills/order-check/v1.md')
    const content = readFileSync(skillFile, 'utf8')
    assert.ok(content.includes('주문 검증'))
  })

  function validSkill() {
    return {
      id: 'order-check',
      purpose: '주문 검증',
      source: '사용자',
      instructions: '주문이 유효한지 확인',
      framework: 'vanilla',
      scope: 'explicit',
      match: 'A',
      rules: [{ kind: 'manual', title: '수동 확인' }],
      critical: false,
    }
  }
})

describe('skills - choose', () => {
  const skills = [
    {
      id: 's1',
      disabled: false,
      scope: 'explicit',
      match: 'A',
      framework: 'vanilla',
      rules: [{ kind: 'manual', title: 'explicit' }],
      version: 1,
      purpose: 'p',
      source: 's',
      instructions: 'i',
      digest: 'd1',
    },
    {
      id: 's2',
      disabled: false,
      scope: 'project',
      framework: 'vanilla',
      rules: [{ kind: 'manual', title: 'project' }],
      version: 1,
      purpose: 'p',
      source: 's',
      instructions: 'i',
      digest: 'd2',
    },
    {
      id: 's3',
      disabled: false,
      scope: 'recommend',
      framework: 'vanilla',
      rules: [{ kind: 'manual', title: 'recommend' }],
      version: 1,
      purpose: 'p',
      source: 's',
      instructions: 'i',
      digest: 'd3',
    },
    {
      id: 's4',
      disabled: true,
      scope: 'explicit',
      match: 'A',
      framework: 'vanilla',
      rules: [{ kind: 'manual', title: 'disabled' }],
      version: 1,
      purpose: 'p',
      source: 's',
      instructions: 'i',
      digest: 'd4',
    },
    {
      id: 's5',
      disabled: false,
      scope: 'explicit',
      match: 'A',
      framework: 'react',
      rules: [{ kind: 'manual', title: 'wrong-framework' }],
      version: 1,
      purpose: 'p',
      source: 's',
      instructions: 'i',
      digest: 'd5',
    },
  ]
  const item = { id: 'A', text: '주문 처리' }

  test('priority: explicit > project > recommend', () => {
    const recommendSkill = { ...skills[2], match: '주문' }
    const allSkills = [...skills, recommendSkill]
    const selected = choose(allSkills, 'vanilla', item)
    assert.equal(selected.length, 3)
    assert.equal(selected[0].id, 's1')
    assert.equal(selected[1].id, 's2')
    assert.equal(selected[2].id, 's3')
  })

  test('disabled skills excluded', () => {
    const selected = choose(skills, 'vanilla', item)
    assert.ok(!selected.some((s) => s.id === 's4'))
  })

  test('framework filter works', () => {
    const selected = choose(skills, 'react', item)
    assert.ok(selected.some((s) => s.id === 's5'))
    assert.ok(!selected.some((s) => s.id === 's1'))
  })

  test('explicit scope matches by id', () => {
    const itemB = { id: 'B', text: '주문 처리' }
    const selected = choose(skills, 'vanilla', itemB)
    assert.ok(!selected.some((s) => s.id === 's1'))
  })

  test('recommend scope matches by text includes', () => {
    const recommendSkill = { ...skills[2], scope: 'recommend', match: '주문' }
    const selected = choose([recommendSkill], 'vanilla', item)
    assert.equal(selected.length, 1)
    assert.equal(selected[0].id, 's3')
  })

  test('recommend scope no match when text not includes', () => {
    const recommendSkill = {
      ...skills[2],
      scope: 'recommend',
      match: '없는텍스트',
    }
    const selected = choose([recommendSkill], 'vanilla', item)
    assert.equal(selected.length, 0)
  })

  test('contains vs forbid conflict detected', () => {
    const conflictSkills = [
      {
        id: 'c1',
        disabled: false,
        scope: 'project',
        framework: 'vanilla',
        rules: [
          { kind: 'contains', title: '필수', value: '주문' },
          { kind: 'forbid', title: '금지', value: '주문' },
        ],
        version: 1,
        purpose: 'p',
        source: 's',
        instructions: 'i',
        digest: 'd',
      },
    ]
    assert.throws(
      () => choose(conflictSkills, 'vanilla', item),
      /필수·금지 규칙 충돌/,
    )
  })

  test('file scope conflict detected', () => {
    const conflictSkills = [
      {
        id: 'f1',
        disabled: false,
        scope: 'project',
        framework: 'vanilla',
        rules: [
          { kind: 'files', title: '파일1', value: 'src/a' },
          { kind: 'files', title: '파일2', value: 'src/b' },
        ],
        version: 1,
        purpose: 'p',
        source: 's',
        instructions: 'i',
        digest: 'd',
      },
    ]
    assert.throws(
      () => choose(conflictSkills, 'vanilla', item),
      /파일 변경 범위가 충돌합니다/,
    )
  })

  test('file scope nested allowed', () => {
    const nestedSkills = [
      {
        id: 'n1',
        disabled: false,
        scope: 'project',
        framework: 'vanilla',
        rules: [
          { kind: 'files', title: '부모', value: 'src' },
          { kind: 'files', title: '자식', value: 'src/components' },
        ],
        version: 1,
        purpose: 'p',
        source: 's',
        instructions: 'i',
        digest: 'd',
      },
    ]
    const selected = choose(nestedSkills, 'vanilla', item)
    assert.equal(selected.length, 1)
  })
})
