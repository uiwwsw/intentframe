import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { storageRuntime } from './storage.mjs'
import { publishAssets, manifestRuntime } from './delivery.mjs'
import { appDir, safe } from './guard.mjs'

// This renderer is shared between the application and the Studio simulation.
export function indicator(mode, previous) {
  const host = document.createElement('div')
  host.setAttribute('data-intent-loading', '')
  host.setAttribute('role', 'status')
  const root = host.attachShadow({ mode: 'open' })
  const refresh = previous && ['auto', 'previous'].includes(mode)
  const label = refresh ? '업데이트 중' : '불러오는 중'
  host.setAttribute('aria-label', label)
  root.innerHTML =
    `<style>
    :host {display:block;background:white;color:#434354;font:14px system-ui,sans-serif;box-sizing:border-box;}
    main {padding:clamp(12px,5%,40px);max-width:720px;margin:auto}
    section{display:flex;justify-content:center;align-items:center;gap:10px;min-height:120px}
    em{display:block;width:19px;height:19px;border-radius:50%;border:2px solid #dfdff6;border-top-color:#4035d4;animation:turn .9s infinite linear}
    b{display:block;background:#e9ebf2;height:14px;border-radius:6px;margin-bottom:16px;animation:pulse 1.2s alternate infinite}
    b:first-child{width:52%;height:26px;margin-bottom:28px}b:nth-child(3){width:75%}b:last-child{height:96px;margin-top:24px}
    aside{background:#3933c9;color:#fff;padding:8px 14px;font-size:13px;text-align:center}
    @keyframes turn{to{transform:rotate(360deg)}} @keyframes pulse{to{opacity:.45}}
    @media(prefers-reduced-motion:reduce){b,em{animation:none}}
  </style>` +
    (refresh
      ? '<aside>업데이트 중</aside>'
      : mode === 'spinner'
        ? '<section><em></em>불러오는 중</section>'
        : '<main><b></b><b></b><b></b><b></b></main>')
  return host
}

export function boot(modes, make) {
  if (window.intentFrame) return
  const mode = () =>
    modes[decodeURIComponent(location.pathname).replace(/\/$/, '') || '/'] ||
    'auto'
  const active = new Map()
  const previous = new WeakMap()
  let initial
  const cold = setTimeout(() => {
    if (
      !document.body ||
      document.body.innerText.trim() ||
      document.querySelector(
        'img,video,canvas,input,button,[data-intent-loading]',
      )
    )
      return
    initial = make(mode(), false)
    initial.style.cssText =
      'position:fixed;inset:0;z-index:2147483645;pointer-events:none'
    document.body.append(initial)
    const observer = new MutationObserver(() => {
      if (
        document.body.innerText.trim() ||
        document.querySelector('img,video,canvas,input,button') ||
        document.querySelectorAll('[data-intent-loading]').length > 1
      )
        finish()
    })
    function finish() {
      observer.disconnect()
      initial.remove()
    }
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    })
    setTimeout(finish, 10000)
  }, 160)
  const cancel = (target) => {
    const item = active.get(target)
    if (item) {
      item.controller.abort()
      item.close()
      active.delete(target)
    }
  }
  function clear(target) {
    cancel(target)
    if (previous.has(target)) target.replaceChildren()
    previous.delete(target)
  }
  const targets = new Set()
  function reset() {
    clearTimeout(cold)
    initial?.remove()
    for (const target of targets) clear(target)
    targets.clear()
  }
  window.addEventListener('pagehide', reset)
  window.intentFrame = {
    reset,
    clear,
    async load({ target, identity, key, load, render }) {
      if (
        !(target instanceof Element) ||
        typeof load !== 'function' ||
        typeof render !== 'function'
      )
        throw Error('Invalid loading target')
      for (const old of targets)
        if (!old.isConnected) {
          clear(old)
          targets.delete(old)
        }
      targets.add(target)
      cancel(target)
      const policy = mode()
      const prior = previous.get(target)
      const scoped =
        typeof identity === 'string' &&
        identity.length > 0 &&
        typeof key === 'string' &&
        key.length > 0
      const reuse =
        scoped &&
        prior &&
        prior.identity === identity &&
        prior.key === key &&
        prior.path === location.href &&
        ['auto', 'previous'].includes(policy)
      if (!reuse) {
        target.replaceChildren()
        previous.delete(target)
      }
      const controller = new AbortController()
      let hint
      target.setAttribute('aria-busy', 'true')
      const timer = setTimeout(
        () => {
          hint = make(policy, !!reuse)
          target.prepend(hint)
        },
        policy === 'auto' ? 160 : 0,
      )
      const close = () => {
        clearTimeout(timer)
        hint?.remove()
        target.removeAttribute('aria-busy')
      }
      active.set(target, { controller, close })
      const path = location.href
      try {
        const value = await load(controller.signal)
        if (controller.signal.aborted) return
        if (location.href !== path) {
          clear(target)
          return
        }
        close()
        render(value, target)
        previous.set(target, { identity, key, path })
        return value
      } catch (error) {
        if (controller.signal.aborted) return
        target.textContent = '불러오지 못했습니다.'
        previous.delete(target)
        throw error
      } finally {
        if (active.get(target)?.controller === controller) {
          close()
          active.delete(target)
        }
      }
    },
  }
}
export function runtime(report) {
  const modes = Object.fromEntries(
    report.nodes
      .filter((n) => n.fields.path)
      .map((n) => [n.fields.path[0], n.settings.loading || 'auto']),
  )
  return (
    '/* IntentFrame managed loading */\n(' +
    boot.toString() +
    ')(' +
    JSON.stringify(modes).replaceAll('<', '\\u003c') +
    ',' +
    indicator.toString() +
    ');'
  )
}
export function prepareLoading(root, report, staticBuild = false) {
  const source =
    runtime(report) +
    manifestRuntime(report) +
    storageRuntime(report, staticBuild)
  if (['react', 'next'].includes(report.settings.framework)) {
    publishAssets(root, report)
    const dir = appDir + '/public'
    mkdirSync(safe(root, dir), { recursive: true })
    const path = safe(root, dir + '/intentframe-loading.js')
    const existing = existsSync(path) ? readFileSync(path, 'utf8') : ''
    if (existing && !existing.startsWith('/* IntentFrame managed loading */'))
      throw Error('Reserved public/intentframe-loading.js')
    if (existing !== source) writeFileSync(path, source)
  }
  return source
}
