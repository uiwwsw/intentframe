import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { safe } from './guard.mjs'

const endpoint = '/__intentframe/store'
const maxBytes = 256 * 1024

// Only the preview server owns this endpoint. QA gets a private in-memory
// database. No requests can select filenames, table names or SQL.
export function attachStore(server, root, testing = false) {
  let db
  server.once('close', () => db?.close())
  async function handle(req, res) {
    const host = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    if (
      req.method !== 'POST' ||
      req.headers.host !== host ||
      req.headers.origin !== 'http://' + host ||
      req.headers['x-intentframe-store'] !== '1' ||
      req.headers['content-type'] !== 'application/json'
    )
      return res.writeHead(403).end()
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > maxBytes) return res.writeHead(413).end()
      chunks.push(chunk)
    }
    let message
    try {
      message = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      return res.writeHead(400).end()
    }
    const { action, key, value } = message ?? {}
    if (
      typeof key !== 'string' ||
      !/^[a-zA-Z0-9.:_-]{1,120}$/.test(key) ||
      !['get', 'set', 'remove'].includes(action) ||
      (action === 'set' && value === undefined)
    )
      return res.writeHead(400).end()
    const { DatabaseSync } = await import('node:sqlite')
    if (!server.listening) return res.writeHead(503).end()
    if (!db) {
      let file = ':memory:'
      if (!testing) {
        const dir = '.intentframe/data'
        mkdirSync(safe(root, dir), { recursive: true, mode: 0o700 })
        // Keep the DB outside the served app and outside version control.
        try {
          writeFileSync(join(safe(root, dir), '.gitignore'), '*\n', {
            flag: 'wx',
          })
        } catch (e) {
          if (e.code !== 'EEXIST') throw e
        }
        file = safe(root, dir + '/app.sqlite')
        for (const suffix of ['-journal', '-wal', '-shm'])
          safe(root, dir + '/app.sqlite' + suffix)
      }
      db = new DatabaseSync(file)
      db.exec(
        'CREATE TABLE IF NOT EXISTS records (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      )
    }
    let result = null
    if (action === 'get') {
      const row = db.prepare('SELECT value FROM records WHERE key=?').get(key)
      if (row) result = JSON.parse(row.value)
    } else if (action === 'set') {
      db.prepare('INSERT OR REPLACE INTO records (key,value) VALUES (?,?)').run(
        key,
        JSON.stringify(value),
      )
    } else db.prepare('DELETE FROM records WHERE key=?').run(key)
    res.end(JSON.stringify({ value: result }))
  }
  return (req, res) => {
    if (req.url !== endpoint) return false
    handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
    return true
  }
}
