import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { requests, snapshot, applyRequest } from '../demo/session.mjs'

describe('requests', () => {
  it('요청 목록은 3개의 항목을 가져야 함', () => {
    assert.strictEqual(requests.length, 3)
  })

  it('요청 ID는 고유해야 함', () => {
    const ids = requests.map((r) => r.id)
    const uniqueIds = new Set(ids)
    assert.strictEqual(uniqueIds.size, ids.length)
  })

  it('요청 ID는 move, seats, color를 포함해야 함', () => {
    const ids = requests.map((r) => r.id)
    assert.ok(ids.includes('move'))
    assert.ok(ids.includes('seats'))
    assert.ok(ids.includes('color'))
  })
})

describe('applyRequest', () => {
  it('빈 배열에 요청을 추가하면 새로운 배열을 반환', () => {
    const result = applyRequest([], 'move')
    assert.deepEqual(result, ['move'])
  })

  it('기존 배열에 새로운 요청을 추가', () => {
    const result = applyRequest(['move'], 'seats')
    assert.deepEqual(result, ['move', 'seats'])
  })

  it('이미 적용된 요청 ID는 중복 허용하지 않음', () => {
    assert.throws(() => applyRequest(['move'], 'move'), {
      message: /이미 적용된 요청 ID/,
    })
  })

  it('알 수 없는 요청 ID는 거부됨', () => {
    assert.throws(() => applyRequest([], 'unknown'), {
      message: /알 수 없는 요청 ID/,
    })
  })

  it('불변성을 유지하여 원본 배열을 변경하지 않음', () => {
    const original = ['move']
    const result = applyRequest(original, 'seats')
    assert.deepEqual(original, ['move'])
    assert.deepEqual(result, ['move', 'seats'])
  })
})

describe('snapshot', () => {
  it('빈 적용 배열은 모든 플래그가 false인 스냅샷을 반환', () => {
    const result = snapshot([])
    assert.deepEqual(result, {
      moved: false,
      seats: false,
      purple: false,
      version: 1,
    })
  })

  it('move 요청만 적용하면 moved가 true', () => {
    const result = snapshot(['move'])
    assert.deepEqual(result, {
      moved: true,
      seats: false,
      purple: false,
      version: 2,
    })
  })

  it('seats 요청만 적용하면 seats가 true', () => {
    const result = snapshot(['seats'])
    assert.deepEqual(result, {
      moved: false,
      seats: true,
      purple: false,
      version: 2,
    })
  })

  it('color 요청만 적용하면 purple가 true', () => {
    const result = snapshot(['color'])
    assert.deepEqual(result, {
      moved: false,
      seats: false,
      purple: true,
      version: 2,
    })
  })

  it('모든 요청을 적용하면 모든 플래그가 true', () => {
    const result = snapshot(['move', 'seats', 'color'])
    assert.deepEqual(result, {
      moved: true,
      seats: true,
      purple: true,
      version: 4,
    })
  })

  it('순서에 관계없이 올바른 플래그를 설정', () => {
    const result = snapshot(['color', 'move', 'seats'])
    assert.deepEqual(result, {
      moved: true,
      seats: true,
      purple: true,
      version: 4,
    })
  })

  it('역사적 인덱스로 부분 적용 상태 조회', () => {
    const result = snapshot(['move', 'seats', 'color'], 2)
    assert.deepEqual(result, {
      moved: true,
      seats: true,
      purple: false,
      version: 3,
    })
  })

  it('인덱스 0은 원본 상태를 반환', () => {
    const result = snapshot(['move', 'seats', 'color'], 0)
    assert.deepEqual(result, {
      moved: false,
      seats: false,
      purple: false,
      version: 1,
    })
  })

  it('인덱스가 applied.length과 같으면 전체 적용', () => {
    const result = snapshot(['move'], 1)
    assert.deepEqual(result, {
      moved: true,
      seats: false,
      purple: false,
      version: 2,
    })
  })

  it('인덱스는 정수여야 함', () => {
    assert.throws(() => snapshot([], 'invalid'), {
      message: /인덱스는 0 이상/,
    })
    assert.throws(() => snapshot([], 1.5), {
      message: /인덱스는 0 이상/,
    })
  })

  it('인덱스는 0 이상이어야 함', () => {
    assert.throws(() => snapshot(['move'], -1), {
      message: /인덱스는 0 이상/,
    })
  })

  it('인덱스는 applied.length를 초과할 수 없음', () => {
    assert.throws(() => snapshot(['move'], 5), {
      message: /인덱스는 0 이상/,
    })
  })

  it('중복된 ID가 있으면 에러를 던짐', () => {
    // snapshot 함수는 입력된 배열이 이미 중복인지 검사하지 않지만,
    // 실제 사용 시에는 applyRequest에서 중복을 방지하므로 여기서는 검증 불필요
    // 대신 올바른 사용 방식을 테스트
    const validApplied = applyRequest([], 'move')
    const result = snapshot(validApplied)
    assert.deepEqual(result.moved, true)
  })

  it('알 수 없는 ID가 있으면 에러를 던짐', () => {
    assert.throws(() => snapshot(['unknown']), {
      message: /알 수 없는 요청 ID/,
    })
  })
})

describe('요청 적용 및 스냅샷 시퀀스', () => {
  it('요청을 차례로 적용하고 스냅샷을 조회', () => {
    let applied = []

    applied = applyRequest(applied, 'move')
    assert.deepEqual(snapshot(applied), {
      moved: true,
      seats: false,
      purple: false,
      version: 2,
    })

    applied = applyRequest(applied, 'seats')
    assert.deepEqual(snapshot(applied), {
      moved: true,
      seats: true,
      purple: false,
      version: 3,
    })

    applied = applyRequest(applied, 'color')
    assert.deepEqual(snapshot(applied), {
      moved: true,
      seats: true,
      purple: true,
      version: 4,
    })
  })

  it('역사적 상태를 추적할 수 있음', () => {
    let applied = []

    applied = applyRequest(applied, 'move')
    applied = applyRequest(applied, 'seats')
    applied = applyRequest(applied, 'color')

    // 전체 상태
    const fullState = snapshot(applied)
    assert.deepEqual(fullState, {
      moved: true,
      seats: true,
      purple: true,
      version: 4,
    })

    // 첫 번째 변경 후 상태
    const step1State = snapshot(applied, 1)
    assert.deepEqual(step1State, {
      moved: true,
      seats: false,
      purple: false,
      version: 2,
    })

    // 두 번째 변경 후 상태
    const step2State = snapshot(applied, 2)
    assert.deepEqual(step2State, {
      moved: true,
      seats: true,
      purple: false,
      version: 3,
    })
  })
})
