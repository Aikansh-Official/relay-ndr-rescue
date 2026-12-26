import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
export function localSecret() {
  mkdirSync('.private', { recursive: true })
  const path = '.private/storage.key'
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 })
  return readFileSync(path)
}
export function storage(db, key = randomBytes(32)) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,data BLOB NOT NULL)',
  )
  const load = db.prepare('SELECT data FROM records WHERE id=?')
  const save = db.prepare('INSERT OR REPLACE INTO records VALUES (?,?)')
  function get(id) {
    const data = load.get(id)?.data
    if (!data) return null
    const decipher = createDecipheriv('aes-256-gcm', key, data.slice(0, 12))
    decipher.setAAD(Buffer.from(id))
    decipher.setAuthTag(data.slice(12, 28))
    return JSON.parse(
      Buffer.concat([decipher.update(data.slice(28)), decipher.final()]),
    )
  }
  function put(id, item) {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(Buffer.from(id))
    const output = Buffer.concat([
      cipher.update(Buffer.from(JSON.stringify(item))),
      cipher.final(),
    ])
    save.run(id, Buffer.concat([iv, cipher.getAuthTag(), output]))
  }
  function ids(prefix) {
    return db
      .prepare('SELECT id FROM records WHERE id GLOB ?')
      .all(prefix + '*')
      .map((row) => row.id)
  }
  return { get, put, ids }
}

export function transaction(db, run) {
  if (db.transactionSync) return db.transactionSync(run)
  db.exec('BEGIN')
  try {
    run()
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
