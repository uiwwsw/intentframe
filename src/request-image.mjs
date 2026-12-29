export function requestImage(ref) {
  return (
    ref?.key === 'requirements' &&
    typeof ref.file === 'string' &&
    !ref.file.includes('://') &&
    /\.(png|jpe?g|webp)$/i.test(ref.file)
  )
}
export function imageLine(ref) {
  if (
    typeof ref !== 'string' ||
    !/^\.\/resources\/[0-9a-f]{8}-[\p{L}\p{N}@._-]+\.[a-zA-Z]+$/u.test(ref) ||
    !requestImage({ key: 'requirements', file: ref })
  )
    throw Error('요청 이미지 경로를 확인하세요.')
  return 'requirements = ![요청 이미지](' + ref + ')'
}
