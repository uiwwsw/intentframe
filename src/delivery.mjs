import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { appIcon } from './app-icon.mjs'
import { targetFor } from './targets.mjs'
import { safe, appDir } from './guard.mjs'

const folder = 'intentframe-pwa'
const icons = new Map()
export function deliveryAssets(report) {
  if (report.existing || report.settings?.output !== 'pwa') return {}
  const name = report.nodes[0].fields.heading?.[0] || 'My app'
  return pwaFiles(name)
}
function pwaFiles(name) {
  const files = {}
  const manifest = {
    name,
    short_name: name.slice(0, 20),
    id: '/',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    theme_color: '#4b0082',
    background_color: '#ffffff',
    icons: [],
  }
  for (const size of [192, 512]) {
    const file = folder + '/icon-' + size + '.png'
    if (!icons.has(size)) icons.set(size, appIcon(size))
    files[file] = icons.get(size)
    manifest.icons.push({
      src: '/' + file,
      sizes: size + 'x' + size,
      type: 'image/png',
    })
  }
  files[folder + '/app.webmanifest'] = Buffer.from(JSON.stringify(manifest))
  return files
}

// Vite and Next serve public/. The vanilla server supplies the same files from memory.
export function publishAssets(root, report) {
  const assets = deliveryAssets(report)
  if (!Object.keys(assets).length) return
  const dir = appDir + '/public/' + folder
  mkdirSync(safe(root, dir), { recursive: true })
  for (const [file, bytes] of Object.entries(assets)) {
    const path = safe(root, appDir + '/public/' + file)
    if (existsSync(path)) {
      const old = readFileSync(path)
      if (old.equals(bytes)) continue
      let managed = false
      if (file.endsWith('.webmanifest')) {
        try {
          const { name } = JSON.parse(old)
          managed = typeof name === 'string' && old.equals(pwaFiles(name)[file])
        } catch {}
      }
      if (!managed) throw Error('Reserved PWA path ' + file)
    }
    writeFileSync(path, bytes)
  }
}
export function manifestRuntime(report) {
  if (report.existing || report.settings?.output !== 'pwa') return ''
  return `
;(()=>{
  if(document.querySelector('link[rel~="manifest"]'))return
  const link=document.createElement('link')
  link.rel='manifest'
  link.href='/intentframe-pwa/app.webmanifest'
  document.head.append(link)
})()`
}

// Use the browser's own installability check in the same isolated local context as QA.
export async function inspectDelivery(page, output, entry) {
  const target = targetFor(output)
  if (target.prototype)
    return {
      pass: false,
      blocked: true,
      reason:
        target.label +
        ' · 웹 시제품만 확인했습니다. 네이티브 빌드와 기기 검증이 필요합니다.',
    }
  if (output === 'mobile-web') {
    const viewport = await page.evaluate(
      () => document.querySelector('meta[name="viewport"]')?.content || '',
    )
    const pass = /width\s*=\s*device-width/i.test(viewport) && !entry.overflow
    return {
      pass,
      reason: pass
        ? '모바일 뷰포트 설정과 화면 너비 확인'
        : '기기 너비 설정 또는 가로 넘침을 확인하세요.',
    }
  }
  if (output !== 'pwa') return
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Page.enable')
    const { url, data, errors } = await session.send('Page.getAppManifest')
    if (!url || !data || errors?.some((e) => e.critical))
      return { pass: false, reason: '웹 앱 매니페스트를 읽을 수 없습니다.' }
    const manifest = JSON.parse(data)
    const launch = new URL(manifest.start_url, url)
    if (
      ![
        'standalone',
        'fullscreen',
        'minimal-ui',
        'window-controls-overlay',
      ].includes(manifest.display) ||
      launch.origin !== new URL(page.url()).origin
    )
      return { pass: false, reason: '앱 실행 모드와 시작 주소를 확인하세요.' }
    const iconsOk = await page.evaluate(
      async ({ icons, url }) => {
        const loaded = await Promise.all(
          (icons || []).slice(0, 12).map(async (icon) => {
            const src = new URL(icon.src, url)
            if (src.origin !== location.origin) return 0
            const image = new Image()
            image.src = src.href
            await image.decode().catch(() => {})
            return image.naturalWidth === image.naturalHeight
              ? image.naturalWidth
              : 0
          }),
        )
        return loaded.some((w) => w >= 192) && loaded.some((w) => w >= 512)
      },
      { icons: manifest.icons, url },
    )
    if (!iconsOk)
      return {
        pass: false,
        reason:
          '앱 아이콘을 불러올 수 없습니다. 192px 및 512px 이미지를 확인하세요.',
      }
    const { installabilityErrors } = await session.send(
      'Page.getInstallabilityErrors',
    )
    if (installabilityErrors.length)
      return {
        pass: false,
        reason:
          'Chrome 설치 조건 · ' +
          installabilityErrors.map((e) => e.errorId).join(', '),
      }
    return {
      pass: true,
      reason: 'Chrome에서 매니페스트, 설치 조건과 아이콘 확인',
    }
  } catch (e) {
    return {
      pass: false,
      blocked: true,
      reason: '설치 검사 불가 · ' + e.message.slice(0, 140),
    }
  } finally {
    await session.detach()
  }
}
