import express from 'express'
import { randomBytes, createHash } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'

const lifetime = 8 * 3600000
const digest = (token) => createHash('sha256').update(token).digest('hex')

// A public login creates a fresh namespace. The browser never chooses its ID.
export function mountDemo(app, { db, store, worker, now, secure, mountDesk }) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS demos (id TEXT PRIMARY KEY, expires INTEGER)',
  )
  db.exec(
    'CREATE TABLE IF NOT EXISTS demo_links (link TEXT PRIMARY KEY, owner TEXT)',
  )
  const routers = new Map()
  function remove(id) {
    routers.delete(id)
    db.prepare('DELETE FROM records WHERE id GLOB ?').run('demo-' + id + '-*')
    db.prepare('DELETE FROM demo_links WHERE owner=?').run(id)
    db.prepare('DELETE FROM demos WHERE id=?').run(id)
  }
  function clean() {
    for (const row of db
      .prepare('SELECT id FROM demos WHERE expires<=? LIMIT 50')
      .all(now()))
      remove(row.id)
  }
  if (worker) worker.cleanDemos = clean
  app.post(
    '/api/login',
    rateLimit({ limit: 12, windowMs: 60000 }),
    (req, res, next) => {
      if (req.body?.password !== 'relay-demo') return next()
      clean()
      const token = randomBytes(32).toString('hex')
      db.prepare('INSERT INTO demos VALUES (?,?)').run(
        digest(token),
        now() + lifetime,
      )
      res
        .cookie('desk', token, {
          httpOnly: true,
          secure,
          sameSite: 'strict',
          maxAge: lifetime,
        })
        .json({ ok: true })
    },
  )
  function workspace(id) {
    if (routers.has(id)) return routers.get(id)
    const prefix = 'demo-' + id + '-'
    const scoped = {
      get: (key) => store.get(prefix + key),
      ids: (key) =>
        store.ids(prefix + key).map((ref) => ref.slice(prefix.length)),
      put(key, value) {
        store.put(prefix + key, value)
        if (key.startsWith('check-'))
          db.prepare('INSERT OR IGNORE INTO demo_links VALUES (?,?)').run(
            key.slice(6),
            id,
          )
      },
    }
    const router = express.Router()
    // Only masked replay data is passed through. No provider or evaluator bindings.
    mountDesk(router, scoped, {
      demo: true,
      rows: worker?.rows,
      pins: worker?.pins,
      logout: () => remove(id),
    })
    if (routers.size >= 24) routers.delete(routers.keys().next().value)
    routers.set(id, router)
    return router
  }
  app.use((req, res, next) => {
    const link = req.path.match(/^\/api\/check\/([a-f0-9-]{36})\/?$/i)
    let id
    if (link)
      id = db
        .prepare('SELECT owner FROM demo_links WHERE link=?')
        .get(link[1])?.owner
    else if (/^\/api\/desk(\/|$)/i.test(req.path)) {
      const token = req.headers.cookie?.match(
        /(?:^|; )desk=([0-9a-f]{64})/,
      )?.[1]
      if (token) id = digest(token)
    }
    if (!id) return next()
    const session = db.prepare('SELECT expires FROM demos WHERE id=?').get(id)
    if (!session) return next()
    if (session.expires <= now()) {
      remove(id)
      return res.sendStatus(link ? 404 : 401)
    }
    return workspace(id)(req, res, (err) =>
      err ? next(err) : res.sendStatus(404),
    )
  })
}
