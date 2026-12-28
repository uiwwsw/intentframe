/**
 * 텍스트에 매칭되는 엘리먼트의 key를 반환하는 함수
 * elements=[{key,label}] 형식의 배열에서 매칭을 수행
 */

function normalizeLabel(label) {
  // trim -> 소문자화 -> 공백 축약
  return label.trim().toLowerCase().replace(/\s+/g, ' ')
}

function matchElement(text, elements) {
  if (!elements || elements.length === 0) {
    return undefined
  }

  const normalizedText = normalizeLabel(text)

  // 후보군 찾기: text에 label이 부분문자열로 포함되고 길이 2 이상
  const candidates = []

  for (const elem of elements) {
    const normalizedLabel = normalizeLabel(elem.label)

    // label 길이 2 이상 확인
    if (normalizedLabel.length < 2) {
      continue
    }

    // text에 부분문자열로 포함되는지 확인
    if (normalizedText.includes(normalizedLabel)) {
      candidates.push({
        label: normalizedLabel,
        key: elem.key,
      })
    }
  }

  // 후보가 없으면 undefined 반환
  if (candidates.length === 0) {
    return undefined
  }

  // 후보들 중 가장 긴 label 찾기
  const maxLen = Math.max(...candidates.map((c) => c.label.length))
  const longestCandidates = candidates.filter((c) => c.label.length === maxLen)

  // 후보가 1개면 key 반환
  if (longestCandidates.length !== 1) {
    return undefined
  }

  return longestCandidates[0].key
}

export { matchElement }
