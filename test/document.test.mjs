import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { extractDocument } from '../src/documents.mjs'

describe('extractDocument', () => {
  it('DOCX: w:p/w:r/w:t 네임스페이스 및 &amp; 탈출 문자', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Hello &amp; World</w:t></w:r></w:p>
    <w:p><w:r><w:t>둘째 줄</w:t></w:r></w:p>
  </w:body>
</w:document>`
    const zip = zipSync({ 'word/document.xml': strToU8(xml) })
    const result = await extractDocument('test.docx', zip)
    assert.deepEqual(result, [
      { location: 'document', text: 'Hello & World\n둘째 줄' },
    ])
  })

  it('PPTX: slide2.xml, slide1.xml 두 장 올바른 순서', async () => {
    const slide1 = `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:sp><p:txBody><a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>첫째 슬라이드</a:t></a:r></a:p></p:txBody></p:sp>
  </p:spTree></p:cSld>
</p:sld>`
    const slide2 = `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:sp><p:txBody><a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>둘째 슬라이드</a:t></a:r></a:p></p:txBody></p:sp>
  </p:spTree></p:cSld>
</p:sld>`
    const zip = zipSync({
      'ppt/slides/slide1.xml': strToU8(slide1),
      'ppt/slides/slide2.xml': strToU8(slide2),
    })
    const result = await extractDocument('test.pptx', zip)
    assert.deepEqual(result, [
      { location: 'slide:1', text: '첫째 슬라이드' },
      { location: 'slide:2', text: '둘째 슬라이드' },
    ])
  })

  it('손상 PDF 거부', async () => {
    const corrupt = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0x00])
    await assert.rejects(extractDocument('bad.pdf', corrupt))
  })

  it('DTD/외부 엔티티 거부', async () => {
    const xml = `<?xml version="1.0"?>
<!DOCTYPE doc [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<doc>&xxe;</doc>`
    const zip = zipSync({ 'word/document.xml': strToU8(xml) })
    await assert.rejects(extractDocument('xxe.docx', zip))
  })

  it('텍스트 없는 문서 거부', async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r></w:r></w:p></w:body>
</w:document>`
    const zip = zipSync({ 'word/document.xml': strToU8(xml) })
    await assert.rejects(extractDocument('empty.docx', zip))
  })
})
