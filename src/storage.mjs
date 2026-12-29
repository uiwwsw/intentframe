// Keep migrated projects on their existing backend. Never provision a cloud service.
export function storagePlan(settings = {}, existing = false) {
  const {
    framework = 'vanilla',
    database = 'auto',
    infrastructure = 'auto',
  } = settings
  if (existing || framework === 'custom')
    return { database: 'existing', infrastructure: 'existing' }
  const host = infrastructure === 'auto' ? 'local' : infrastructure
  const embedded = host === 'local' && framework === 'vanilla'
  if (database === 'sqlite' && !embedded)
    throw Error('SQLite는 바닐라 프로젝트의 로컬 서버에서 사용할 수 있습니다.')
  return {
    database:
      database === 'auto' ? (embedded ? 'sqlite' : 'indexeddb') : database,
    infrastructure: host,
  }
}

export function storageInstructions(settings, existing) {
  const plan = storagePlan(settings, existing)
  return {
    ...plan,
    instruction:
      plan.database === 'existing'
        ? 'Preserve the existing infrastructure and data access layer.'
        : plan.database === 'none'
          ? 'Do not persist user data.'
          : 'For non-sensitive application data use the managed async API window.intentFrame.store.get(key), .set(key, jsonValue), .remove(key). Missing keys return null. Use short ASCII keys with letters, digits, dots, colons, underscores or hyphens. Use a local TypeScript declaration if necessary. Single-user prototype only. Do not store passwords, tokens or payment data, create deployment resources, or claim remote persistence.',
  }
}

// Serialized into generated apps. Persistent access is lazy.
function installStore(database) {
  if (!window.intentFrame) return
  let opening
  async function operation(action, key, value) {
    if (typeof key !== 'string' || !/^[a-zA-Z0-9.:_-]{1,120}$/.test(key))
      throw Error('Invalid key')
    if (database === 'sqlite') {
      const response = await fetch('/__intentframe/store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-IntentFrame-Store': '1',
        },
        body: JSON.stringify({ action, key, value }),
      })
      if (!response.ok) throw Error('저장소 요청 실패')
      return (await response.json()).value
    }
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('intentframe-app', 1)
      request.onupgradeneeded = () =>
        request.result.createObjectStore('records')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const db = await opening
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(
        'records',
        action === 'get' ? 'readonly' : 'readwrite',
      )
      const store = transaction.objectStore('records')
      const request =
        action === 'get'
          ? store.get(key)
          : action === 'set'
            ? store.put(value, key)
            : store.delete(key)
      transaction.oncomplete = () =>
        resolve(action === 'get' ? (request.result ?? null) : null)
      transaction.onabort = () => reject(transaction.error)
    })
  }
  window.intentFrame.store = Object.freeze({
    get: (key) => operation('get', key),
    set: (key, value) => operation('set', key, value),
    remove: (key) => operation('remove', key),
  })
}

export function storageRuntime(report, staticBuild = false) {
  const { database } = storagePlan(report.settings, report.existing)
  if (['none', 'existing'].includes(database)) return ''
  const driver = staticBuild ? 'indexeddb' : database
  return '\n;(' + installStore.toString() + ')(' + JSON.stringify(driver) + ');'
}
