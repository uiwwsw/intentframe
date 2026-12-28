/**
 * IntentFrame 콘서트 예약 데모 - 순수 JS 상태 로직
 * DOM이나 외부 라이브러리 없이 순수 JS로 구현된 상태 관리 모듈
 */

/**
 * 요청 목록 - 이동, 좌석 표시, 디자인 변경
 */
export const requests = [
  { id: 'move', label: '예매 버튼을 날짜 위로 옮겨 줘', kind: 'QA 수정' },
  { id: 'seats', label: '남은 좌석을 보여 줘', kind: '신규 기능' },
  { id: 'color', label: '티켓을 보라색으로 바꿔 줘', kind: '디자인' },
]

/**
 * 스냅샷 생성 함수
 * @param {string[]} applied - 적용된 요청 ID 배열
 * @param {number} [index=applied.length] - 역사적 인덱스 (0 = 원본)
 * @returns {object} 스냅샷 객체
 */
export function snapshot(applied, index = applied.length) {
  // 요청 ID 검증: 고유성 확인
  const uniqueIds = new Set(applied)
  if (uniqueIds.size !== applied.length) {
    throw new Error('요청 ID는 반복될 수 없습니다')
  }

  // 모든 ID가 requests에 존재하는지 검증
  const validIds = new Set(requests.map((r) => r.id))
  for (const id of applied) {
    if (!validIds.has(id)) {
      throw new Error(`알 수 없는 요청 ID: ${id}`)
    }
  }

  // 인덱스 검증: 0 이상이고 applied.length 이하여야 함
  if (!Number.isInteger(index) || index < 0 || index > applied.length) {
    throw new Error(`인덱스는 0 이상 ${applied.length} 이하여야 합니다`)
  }

  // applied.slice(0, index)로 상태 계산
  const currentApplied = applied.slice(0, index)

  return {
    moved: currentApplied.includes('move'),
    seats: currentApplied.includes('seats'),
    purple: currentApplied.includes('color'),
    version: index + 1,
  }
}

/**
 * 요청 적용 함수
 * @param {string[]} applied - 현재 적용된 요청 ID 배열
 * @param {string} id - 적용할 요청 ID
 * @returns {string[]} 새로운 요청 배열
 */
export function applyRequest(applied, id) {
  // 알 수 없는 ID 검사
  const validIds = new Set(requests.map((r) => r.id))
  if (!validIds.has(id)) {
    throw new Error(`알 수 없는 요청 ID: ${id}`)
  }

  // 중복 검사
  if (applied.includes(id)) {
    throw new Error(`이미 적용된 요청 ID: ${id}`)
  }

  // 새로운 배열 반환 (불변성 유지)
  return [...applied, id]
}
