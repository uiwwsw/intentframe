import { readFileSync, lstatSync } from 'node:fs'
import { targetFor } from './targets.mjs'
import { safe, hash } from './guard.mjs'

export function collectRequirements(root, project, node, archivedPlan) {
  const requirements = []
  const addedIds = new Set()

  const add = (source, text, origin, manual = false) => {
    let material = ''
    if (
      manual &&
      origin === 'plan' &&
      !archivedPlan &&
      /\.(pdf|pptx|docx)$/i.test(source) &&
      !/^https?:/i.test(source)
    ) {
      try {
        const file = safe(root, source)
        const stat = lstatSync(file)
        if (stat.isFile() && stat.size <= 20 * 1024 * 1024)
          material = hash(readFileSync(file))
      } catch {
        /* The analyzer reports missing resources. */
      }
    }
    const id =
      'REQ-' +
      hash(
        JSON.stringify([
          node.id,
          source,
          text,
          ...(material ? [material] : []),
        ]),
      ).slice(0, 12)
    if (addedIds.has(id)) return
    const req = { id, source, text, origin }
    if (manual !== false) req.manual = manual
    requirements.push(req)
    addedIds.add(id)
  }

  // Collect from fields
  ;['requirements', 'acceptance', 'scenario'].forEach((field) => {
    if (node.fields && Array.isArray(node.fields[field])) {
      node.fields[field].forEach((text) => {
        const image =
          field === 'requirements' &&
          text.match(/^!\[요청 이미지\]\((\.\/resources\/[^()]+)\)$/)
        if (image) {
          const source = image[1].slice(2)
          const file =
            node.resources?.find(
              (r) => r.key === 'requirements' && r.file?.endsWith('/' + source),
            )?.file || image[1]
          add(
            file,
            '요청 이미지 · ' +
              file
                .split('/')
                .pop()
                .replace(/^[a-f0-9]{8}-/, ''),
            'image',
            true,
          )
          return
        }
        add(
          `${node.file}#${field}`,
          text,
          field === 'requirements' ? 'user' : field,
        )
      })
    }
  })

  // Collect from resources
  const globals = (project.resources || []).filter(
    (r) =>
      r.key !== 'design' || !node.resources?.some((x) => x.key === 'design'),
  )
  ;[...globals, ...(node.resources || [])].forEach((r) => {
    if (r.key === 'design') {
      add(r.file || r.url || 'unknown', '시안과 화면 비교', 'design')
    } else if (r.key === 'plan') {
      try {
        if (!r.file || !/\.(md|markdown|txt|csv|json)$/i.test(r.file)) {
          throw new Error('Unsupported')
        }
        let content
        if (archivedPlan) content = archivedPlan(r)
        else {
          const path = safe(root, r.file)
          const stats = lstatSync(path)
          if (stats.size > 256000 || !stats.isFile())
            throw new Error('Not a file')
          content = readFileSync(path, 'utf8')
        }
        if (content.length > 64000) throw new Error('Oversized')

        let found = false
        content.split('\n').forEach((line) => {
          const trimmed = line.trim()
          if (!trimmed) return
          if (trimmed.startsWith('#') || trimmed.startsWith('```')) return

          const text = trimmed.replace(/^[-*+]\s+|^[0-9]+\.\s+/, '')
          if (!text) return
          found = true
          add(r.file, text, 'plan')
        })
        if (!found) throw new Error('Empty')
      } catch (e) {
        add(
          r.file || r.url || 'unknown',
          '계획 문서 검토 필요: ' + (r.file || r.url || 'unknown'),
          'plan',
          true,
        )
      }
    }
  })

  const output = node.settings?.output ?? 'web'
  if (output !== 'web') {
    const target = targetFor(output)
    add(
      'intent.md#output',
      target.prototype
        ? target.label + ' 네이티브 빌드 및 기기 검증'
        : output === 'pwa'
          ? '설치형 웹앱 매니페스트 및 아이콘 확인'
          : '모바일 뷰포트와 가로 넘침 확인',
      'delivery',
    )
  }
  // Default lifecycle
  if (
    node.settings?.pixelPerfect &&
    !requirements.some(
      (r) => r.origin === 'design' && node.designs?.includes(r.source),
    )
  ) {
    add('system', '픽셀 검사용 로컬 디자인 이미지 필요', 'missingDesign', true)
  }
  if (
    node.settings?.lifecycleTest ||
    node.settings?.monkeyTest ||
    [node.qa, ...(node.variants || [])].some(
      (q) => q?.policy?.plan || q?.policy?.monkey,
    )
  ) {
    add('system', '진입·렌더링·이탈·재진입', 'policy')
  }

  return requirements
}
