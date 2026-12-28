import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  statSync,
} from 'node:fs'
import { safe, hash } from './guard.mjs'

export function testPolicy(root, id, variant, value) {
  const dir = '.intentframe/qa'
  const path = safe(
    root,
    dir + '/tests-' + hash(JSON.stringify([id, variant])) + '.json',
  )
  if (value === undefined)
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  const policy = {
    pixels: value.pixels === true,
    monkey: value.monkey === true,
    plan: value.plan === true,
  }
  if (policy.pixels && !variant)
    throw Error('픽셀 검사는 디자인 이미지가 필요합니다.')
  mkdirSync(safe(root, dir), { recursive: true })
  writeFileSync(path, JSON.stringify(policy))
  return policy
}

// Interpret explicit interactions only. Unreadable plans must not pass silently.
export function planSteps(root, resources) {
  const plans = resources.filter((r) => r.key === 'plan')
  const scenarios = new Set(),
    issues = []
  if (!plans.length) issues.push('기획서가 없습니다.')
  for (const { file } of plans) {
    if (
      !file ||
      !/[.](md|txt|markdown)$/i.test(file) ||
      statSync(safe(root, file)).size > 1024 * 1024
    ) {
      issues.push('1MB 이하 Markdown 또는 텍스트 기획서를 첨부하세요.')
      continue
    }
    let found = false
    for (const line of readFileSync(safe(root, file), 'utf8').split(/\r?\n/)) {
      const text = line
        .trim()
        .replace(/^[-*+]\s+(?:\[[ xX]\]\s*)?/, '')
        .replace(/^(?:scenario|시나리오)\s*[:=]\s*/i, '')
      const prose = text.match(
        /^["“‘'](.+?)["”’']\s*(?:버튼)?(?:을|를)?\s*(?:누르면|클릭하면)\s*["“‘'](.+?)["”’'](?:이|가)?\s*(?:보인다|표시된다|나타난다|표시됩니다|보입니다)\.?$/,
      )
      const parts = prose
        ? prose.slice(1)
        : text.split(/→|->/).map((s) => s.trim())
      if (parts.length === 1) continue
      if (parts.length > 3 || parts.some((s) => !s || s.length > 160)) {
        issues.push('시나리오 문구를 확인하세요.')
        continue
      }
      found = true
      if (scenarios.size >= 10) {
        issues.push('기획서 시나리오는 최대 10개입니다.')
        break
      }
      scenarios.add(parts.join(' → '))
    }
    if (!found) issues.push(file + ' · 버튼 → 표시 문구 형식이 필요합니다.')
  }
  return { scenarios: [...scenarios], issues }
}

export async function monkey(page, seed, count = 50) {
  const report = { seed, count, completed: 0, pass: false, actions: [] }
  let random = seed
  const pick = (n) => {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0
    return Math.floor((random * n) / 4294967296)
  }
  const actions = [
    'Tab',
    'Shift+Tab',
    'ArrowDown',
    'ArrowUp',
    'Escape',
    'click',
    'scroll',
  ]
  const initial = page.url()
  try {
    // Freeze network after the initial render, including navigation and form submissions.
    await page.context().setOffline(true)
    await page.route('**/*', (route) => route.abort())
    for (let i = 0; i < count; i++) {
      let action = actions[pick(actions.length)]
      if (action === 'click') {
        const buttons = page.locator(
          'button:visible:enabled:not([form]):not([type=submit]):not(form button),input[type=checkbox]:visible:enabled:not(form input)',
        )
        const count = await buttons.count()
        if (count) {
          const index = pick(count)
          action += ' ' + index
          await buttons.nth(index).click({ timeout: 1000 })
        } else action = 'Tab'
      }
      if (action === 'scroll') await page.mouse.wheel(0, pick(2) ? 260 : -260)
      else if (!action.startsWith('click')) await page.keyboard.press(action)
      report.actions.push(action)
      await page.waitForTimeout(25)
      if (
        page.url() !== initial ||
        !(await page.evaluate(
          () =>
            document.body?.innerText.trim() ||
            !!document.querySelector('img,svg,canvas,video,input,button'),
        ))
      )
        throw Error('페이지 이탈 또는 빈 화면')
      report.completed++
    }
    report.pass = true
  } catch (e) {
    report.reason = e.message.split('\n')[0].slice(0, 160)
  }
  return report
}
