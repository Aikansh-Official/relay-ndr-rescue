import { storage } from '../server/store.js'
import { createHash } from 'node:crypto'

// Keep SQL statements shared with the local node:sqlite implementation.
export function database(storage) {
  const exec = (sql, ...args) =>
    storage.sql.exec(
      sql,
      ...args.map((value) =>
        Buffer.isBuffer(value) ? Uint8Array.from(value).buffer : value,
      ),
    )
  return {
    exec,
    transactionSync: (fn) => storage.transactionSync(fn),
    prepare(sql) {
      return {
        run: (...args) => exec(sql, ...args),
        get: (...args) => {
          const row = exec(sql, ...args).next().value
          if (row?.data instanceof ArrayBuffer)
            row.data = new Uint8Array(row.data)
          return row
        },
        all: (...args) => exec(sql, ...args).toArray(),
      }
    },
  }
}
export function sessionStore(db, key, scope, lifetime) {
  const records = storage(db, key)
  db.exec(
    'CREATE TABLE IF NOT EXISTS expiry(id TEXT PRIMARY KEY, until INTEGER)',
  )
  const id = (token) =>
    scope + '-' + createHash('sha256').update(token).digest('hex')
  const remove = (ref) => {
    db.prepare('DELETE FROM records WHERE id=?').run(ref)
    db.prepare('DELETE FROM expiry WHERE id=?').run(ref)
  }
  return {
    get(token) {
      if (!token) return
      const ref = id(token)
      if (
        db.prepare('SELECT until FROM expiry WHERE id=?').get(ref)?.until >
        Date.now()
      )
        return records.get(ref)
    },
    set(token, value) {
      const ref = id(token)
      records.put(ref, value)
      db.prepare('INSERT OR REPLACE INTO expiry VALUES (?,?)').run(
        ref,
        Date.now() + lifetime,
      )
    },
    delete(token) {
      if (token) remove(id(token))
    },
    clean() {
      for (const { id } of db
        .prepare('SELECT id FROM expiry WHERE until<=?')
        .all(Date.now()))
        remove(id)
    },
  }
}
