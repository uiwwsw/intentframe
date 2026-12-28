export function suggest(text) {
  const s = text.trim()
  const result = (kind, question = '', statement = s) => ({
    kind,
    statement,
    question,
  })
  if (/\S\s*(?:→|->)\s*\S/.test(s)) return result('scenario')
  if (/(?:있다|있어요|있습니다|보인다|배치되어 있다|표시된다)[.]?$/.test(s))
    return result(
      'observation',
      '현재 상태인가요, 앞으로 지켜야 할 조건인가요?',
    )
  if (/이렇게|저렇게|그렇게|이거|이 버튼|적당히|알아서/.test(s))
    return result('ambiguous', '어떤 대상을 어떻게 바꾸고 무엇으로 확인할까요?')
  const statement = s
    .replace(/옮겨\s*(?:줘|주세요)[.]?$/, '옮긴다.')
    .replace(/보여\s*(?:줘|주세요)[.]?$/, '표시한다.')
    .replace(/바꿔\s*(?:줘|주세요)[.]?$/, '바꾼다.')
    .replace(/해\s*(?:줘|주세요)[.]?$/, '한다.')
  return statement === s
    ? result('requirement')
    : result('change', '', statement)
}
