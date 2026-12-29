import { hash } from './guard.mjs'
import { event } from './history.mjs'
import { candidateStates } from './feature-plan.mjs'
import { focusFeature } from './feature-focus.mjs'

const sensitive =
  /(password|secret|auth(?:orization)?|cookie|token|api[_-]?key|sessionid|bearer\s+)/i
const line = (s, n) =>
  typeof s === 'string' && s.trim() && s.length <= n && !/[\x00-\x1f]/.test(s)
export function localEntry(raw, path) {
  if (!line(raw, 1024) || !/^\/(?!\/)/.test(raw) || raw.includes('\\')) return
  try {
    const base = 'http://127.0.0.1'
    const url = new URL(raw, base)
    if (
      url.origin !== base ||
      decodeURIComponent(url.pathname) !== path ||
      raw.split(/[?#]/)[0] !== path
    )
      return
    const extra = decodeURIComponent(url.search + url.hash)
    if (sensitive.test(extra) || /https?:|\/\/|\\|[\x00-\x1f]/i.test(extra))
      return
    return url.pathname + url.search + url.hash
  } catch {
    return
  }
}
export function featureSource(node, lock) {
  return hash(
    JSON.stringify([
      node.fields.path[0],
      node.fields.owns.map((f) => [f, lock[f]]),
    ]),
  )
}
function basis(item) {
  return hash(JSON.stringify([item.id, item.text, item.expected]))
}
function safeSeed(value, depth = 0) {
  if (depth > 9) return false
  if (typeof value === 'string')
    return !/(https?:|\/\/|data:|javascript:|[<>]|bearer\s+)/i.test(value)
  if (value === null || typeof value !== 'object') return true
  return Object.entries(value).every(
    ([k, v]) =>
      !['__proto__', 'constructor', 'prototype'].includes(k) &&
      !sensitive.test(k) &&
      safeSeed(v, depth + 1),
  )
}
function clean(entry, path, managed) {
  const { url, label, focus, draft, seed } = entry
  const target = localEntry(url, path)
  if (!target || !line(label, 120)) return
  const data = { url: target, label }
  if (managed) {
    if (focus && line(focus, 160)) data.focus = focus
    if (data.focus && line(draft, 240) && !sensitive.test(draft))
      data.draft = draft
    if (seed != null) {
      if (
        typeof seed !== 'object' ||
        Array.isArray(seed) ||
        !safeSeed(seed) ||
        Object.keys(seed).some((k) => !/^[a-z0-9._:-]{1,128}$/i.test(k))
      )
        return
      data.seed = seed
    }
  }
  if (
    !data.focus &&
    target === encodeURI(path) &&
    !Object.keys(data.seed || {}).length
  )
    return
  return JSON.stringify(data).length <= 12000 ? data : undefined
}
export function saveFeatures(root, node, source, items, rows, managed) {
  const candidates = candidateStates(rows, items)
  const entries = []
  for (const c of candidates) {
    const state = clean(c, node.fields.path[0], managed)
    if (state)
      entries.push({
        id: c.id,
        basis: basis(items.find((i) => i.id === c.id)),
        state,
      })
  }
  if (entries.length)
    event(root, node.id, { type: 'feature-states', source, entries })
  return entries.length
}
export function featureFor(node, item, history, managed) {
  if (!item) return
  const key = basis(item)
  for (const row of history) {
    if (row.type !== 'feature-states' || row.source !== node.featureSource)
      continue
    const match = row.entries.find((e) => e.id === item.id && e.basis === key)
    if (match) return clean(match.state, node.fields.path[0], managed)
  }
}

// This code runs only on an isolated local preview origin.
function installExample(feature, focusFeature) {
  if (window.intentFrame?.store) {
    const key = 'intentframe.example'
    const type = performance.getEntriesByType('navigation')[0]?.type
    let data = new Map(Object.entries(feature.seed || {}))
    if (
      type === 'reload' ||
      type === 'back_forward' ||
      document.referrer.startsWith(location.origin + '/')
    ) {
      try {
        const saved = sessionStorage.getItem(key)
        if (saved) {
          data = new Map(JSON.parse(saved))
          feature.draft = undefined
        }
      } catch {}
    }
    function save() {
      try {
        sessionStorage.setItem(key, JSON.stringify([...data]))
      } catch {}
    }
    save()
    window.intentFrame.store = Object.freeze({
      get: async (k) => structuredClone(data.get(k) ?? null),
      set: async (k, v) => {
        data.set(k, structuredClone(v))
        save()
      },
      remove: async (k) => {
        data.delete(k)
        save()
      },
    })
  }
  if (
    feature.focus &&
    location.pathname === new URL(feature.url, location.origin).pathname
  )
    document.addEventListener('DOMContentLoaded', () => focusFeature(feature), {
      once: true,
    })
}
export function exampleRuntime(feature) {
  const data = JSON.stringify(JSON.stringify(feature)).replaceAll(
    '<',
    '\\u003c',
  )
  return (
    '\n;(' +
    installExample.toString() +
    ')(JSON.parse(' +
    data +
    '),' +
    focusFeature.toString() +
    ');'
  )
}
