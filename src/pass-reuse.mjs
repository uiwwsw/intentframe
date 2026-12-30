export function reusablePasses({ first, last, id, title, index, count, at }) {
  if (
    !Array.isArray(first) ||
    !Array.isArray(last) ||
    !first.length ||
    first.length !== last.length
  )
    return null
  function get(row) {
    if (row?.error || !Array.isArray(row?.lifecycle?.tests)) return null
    const matching = row.lifecycle.tests.filter(
      (t) => t?.id === id && !t.caseKey,
    )
    const test = matching[index]
    return matching.length === count &&
      test?.title === title &&
      test.status === 'pass'
      ? test
      : null
  }
  const saved = []
  for (const [i, row] of last.entries()) {
    const test = get(row)
    if (
      !test ||
      !get(first[i]) ||
      first[i].variant !== row.variant ||
      !row.key
    )
      return null
    saved.push({
      status: 'pass',
      reason: test.reason,
      image: test.image,
      at: test.at || at,
      reusedFrom: test.reusedFrom || row.key,
    })
  }
  return saved
}
