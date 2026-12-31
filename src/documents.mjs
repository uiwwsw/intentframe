import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from 'node:worker_threads'
import { extname } from 'node:path'

// Parse only text-bearing parts. Never unpack paths, follow relationships,
// fetch external entities or run macros. Bound both CPU time and expansion.
async function readParts(name, data) {
  const ext = extname(name).toLowerCase()
  const parts = []
  function add(location, text) {
    text = text.replace(/[\x01-\x08\x0b\x0c\x0e-\x1f]/g, ' ').trim()
    if (!text)
      throw Error(location + ' 내용이 비어 있습니다. 이미지로 첨부하세요.')
    parts.push({ location, text })
    if (
      parts.length > 120 ||
      parts.reduce((n, p) => n + p.text.length, 0) > 64000
    )
      throw Error('120개 구간, 64,000자 이내로 나눠 주세요.')
  }
  if (ext === '.pdf') {
    const { getDocumentProxy, extractText } = await import('unpdf')
    const pdf = await getDocumentProxy(new Uint8Array(data), {
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
    })
    try {
      if (pdf.numPages > 120) throw Error('120페이지 이내로 나눠 주세요.')
      const { text } = await extractText(pdf, { mergePages: false })
      text.forEach((s, i) => add('page:' + (i + 1), s))
    } finally {
      await pdf.loadingTask.destroy()
    }
  } else if (ext === '.pptx' || ext === '.docx') {
    const { unzipSync } = await import('fflate')
    const { SaxesParser } = await import('saxes')
    const ppt = ext === '.pptx'
    const wanted = ppt
      ? /^ppt\/slides\/slide[1-9]\d*\.xml$/
      : /^word\/document\.xml$/
    const seen = new Set()
    let size = 0
    const files = unzipSync(data, {
      filter: (f) => {
        if (!wanted.test(f.name)) return false
        if (
          seen.has(f.name) ||
          seen.size >= 120 ||
          (size += f.originalSize) > 8 * 1024 * 1024
        )
          throw Error('압축 내용이 너무 크거나 중복됩니다.')
        seen.add(f.name)
        return true
      },
    })
    for (const file of Object.keys(files).sort((a, b) =>
      a.localeCompare(b, 'en', { numeric: true }),
    )) {
      const parser = new SaxesParser()
      let body = '',
        inside = false
      parser.on('doctype', () => {
        throw Error('외부 문서 정의를 사용할 수 없습니다.')
      })
      parser.on('opentag', (tag) => {
        inside = /(^|:)t$/.test(tag.name)
      })
      parser.on('text', (s) => {
        if (inside) body += s
      })
      parser.on('closetag', (tag) => {
        inside = false
        if (/(^|:)p$/.test(tag.name)) body += '\n'
      })
      parser
        .write(new TextDecoder('utf8', { fatal: true }).decode(files[file]))
        .close()
      add(ppt ? 'slide:' + file.match(/(\d+)\.xml$/)[1] : 'document', body)
    }
  }
  if (!parts.length) throw Error('텍스트를 추출할 수 없습니다.')
  return parts
}

if (!isMainThread && workerData?.intentDocument) {
  try {
    parentPort.postMessage({
      parts: await readParts(workerData.name, workerData.bytes),
    })
  } catch (e) {
    parentPort.postMessage({
      error:
        e.code === 'ERR_MODULE_NOT_FOUND'
          ? '문서 모듈 설치 필요 · npm install unpdf fflate saxes'
          : /password/i.test(e.message)
            ? '암호를 해제한 사본을 첨부하세요.'
            : '문서 손상, 빈 본문 또는 추출 한도 초과 · 텍스트나 이미지로 나눠 첨부하세요.',
    })
  }
}
export async function extractDocument(name, bytes) {
  if (!bytes.length || bytes.length > 20 * 1024 * 1024)
    throw Error('파일 크기를 확인하세요.')
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { intentDocument: true, name, bytes },
      env: {},
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 192 },
    })
    const timer = setTimeout(() => {
      reject(Error('문서 읽기 시간 초과'))
      worker.terminate()
    }, 15000)
    worker.once('message', (msg) => {
      if (msg.error) reject(Error(msg.error))
      else resolve(msg.parts)
      worker.terminate()
    })
    worker.once('error', () => reject(Error('문서 분석 실패')))
    worker.once('exit', () => {
      clearTimeout(timer)
      reject(Error('문서 읽기 중단'))
    })
  })
}
