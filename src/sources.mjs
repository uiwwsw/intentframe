import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, extname, basename } from 'node:path'
import { hash, safe } from './guard.mjs'
import { extractDocument } from './documents.mjs'
import { evidence as readEvidence } from './history.mjs'

export function sensitive(value) {
  return /-----BEGIN (?:\w+ )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?)[\w-]{20,}|AKIA[A-Z0-9]{16}|(?:password|access_token|api[_-]?key|authorization)["']?\s*[:=]\s*["']?(?:bearer\s+)?[^\s"']{8,}/i.test(
    value,
  )
}
export const sourceId = (ref, digest) =>
  'SRC-' + hash(JSON.stringify([ref, digest])).slice(0, 16)

export async function prepareSources(root, report, node, agent, extra, cwd) {
  const manifest = [],
    evidence = Object.create(null),
    images = [],
    seen = new Set()
  let total = 0,
    chars = 0
  const problem = (name, reason) => {
    throw Error(basename(name) + ' · ' + reason)
  }
  const refs = [
    ...report.nodes[0].resources.map((r) => ({ ...r, scope: 'project' })),
    ...node.resources,
    ...extra.map((r) => ({
      ...r,
      file: r.name,
      key: r.image ? 'requirements' : 'plan',
      added: true,
    })),
  ]
  for (const r of refs) {
    const name = r.file || r.url
    const scope = r.scope || node.id
    if (r.url) {
      if (sensitive(name) || new URL(name).username || new URL(name).password)
        throw Error('인증 정보가 있는 링크는 제거하세요.')
      if (!seen.has(name))
        manifest.push({
          id: sourceId(name, hash(name)),
          scope,
          kind: r.key,
          name,
          digest: hash(name),
          status: 'link-only',
        })
      seen.add(name)
      continue
    }
    const digest = r.added ? r.digest : report.lock[name]
    if (!digest) problem(name, '원본을 확인하세요.')
    const id = sourceId(name, digest)
    if (seen.has(id)) continue
    seen.add(id)
    const ext = extname(name).toLowerCase()
    if (/(^|\/)\.env(?:\.|$)|\.(pem|key|p12|pfx)$/i.test(name))
      problem(name, '비밀 파일은 전달할 수 없습니다.')
    const path = r.added ? null : safe(root, name)
    const limit = 20 * 1024 * 1024
    if (path && statSync(path).size > limit)
      problem(name, '20MB 이내로 나눠 주세요.')
    const bytes = r.added
      ? readEvidence(root, node.id, digest)
      : readFileSync(path)
    if (!bytes.length || bytes.length > limit || hash(bytes) !== digest)
      problem(name, '원본 크기 또는 변경 여부를 확인하세요.')
    if ((total += bytes.length) > 48 * 1024 * 1024)
      problem(name, '첨부 합계 48MB를 넘었습니다. 요청을 나눠 주세요.')
    const file = join(
      cwd,
      'source-' + manifest.length + (/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''),
    )
    const entry = { id, scope, kind: r.key, name, digest, status: 'text' }
    const ref = r.added ? id : name
    if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      if (!['codex', 'claude'].includes(agent))
        problem(
          name,
          '이 CLI의 이미지 전달을 확인하지 못했습니다. Codex, Claude 또는 설명을 사용하세요.',
        )
      entry.status = 'image'
      entry.imageIndex = images.length
      images.push({ name, file, ext, bytes })
    } else {
      let parts
      try {
        if (['.pdf', '.pptx', '.docx'].includes(ext)) {
          parts = await extractDocument(name, bytes)
          entry.status = 'extracted-text'
        } else if (
          ['.txt', '.md', '.markdown', '.csv', '.json'].includes(ext)
        ) {
          parts = [
            {
              location: 'text',
              text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
            },
          ]
        } else if (
          ['design', 'requirements', 'plan', 'references'].includes(r.key)
        ) {
          throw Error('지원하지 않는 첨부입니다. 텍스트나 이미지로 변환하세요.')
        } else {
          entry.status = 'reference'
          manifest.push(entry)
          continue
        }
      } catch (e) {
        problem(name, e.message)
      }
      const value =
        entry.status === 'text'
          ? parts[0].text
          : parts.map((p) => '[' + p.location + ']\n' + p.text).join('\n\n')
      if (
        !value.trim() ||
        value.includes('\0') ||
        value.length > 66000 ||
        (chars += value.length) > 240000
      )
        problem(name, '본문을 확인하고 64,000자 이내로 나눠 주세요.')
      if (sensitive(value)) problem(name, '비밀값을 제거한 뒤 다시 첨부하세요.')
      entry.locations = parts.map((p) => p.location)
      entry.evidenceKey = ref
      evidence[ref] = value
    }
    writeFileSync(file, bytes, { flag: 'wx', mode: 0o400 })
    manifest.push(entry)
  }
  return { manifest, images, evidence }
}

export function claudeMessage(prompt, images) {
  const content = [
    { type: 'text', text: prompt },
    ...images.map(({ bytes, ext }) => ({
      type: 'image',
      source: {
        type: 'base64',
        media_type: ext === '.jpg' ? 'image/jpeg' : 'image/' + ext.slice(1),
        data: bytes.toString('base64'),
      },
    })),
  ]
  return (
    JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n'
  )
}
export function claudeResult(stdout) {
  const result = stdout
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
    .findLast((r) => r.type === 'result')
  if (!result) throw Error('Claude 이미지 응답 오류')
  return JSON.stringify(result)
}
