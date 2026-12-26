import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { request } from 'node:http'
import { createApp } from '../server/app.js'

test('public mode requires the configured HTTPS origin and protects desk cookies', async (t) => {
  const db = new DatabaseSync(':memory:')
  const previousPassword = process.env.DESK_PASSWORD
  process.env.DESK_PASSWORD = 'test-password-not-real'
  const server = createApp({
    db,
    consoleEnabled: true,
    publicOrigin: 'https://relay.example.test',
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => {
    server.close()
    db.close()
    if (previousPassword === undefined) delete process.env.DESK_PASSWORD
    else process.env.DESK_PASSWORD = previousPassword
  })
  const base = `http://127.0.0.1:${server.address().port}`
  const call = (path, { host = 'relay.example.test', origin, body } = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        base + path,
        {
          method: body ? 'POST' : 'GET',
          headers: {
            Host: host,
            ...(origin ? { Origin: origin } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
        },
        (res) => {
          res.resume()
          res.once('end', () =>
            resolve({
              status: res.statusCode,
              headers: { get: (name) => res.headers[name] },
            }),
          )
        },
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
  assert.equal((await call('/health', { host: 'evil.example' })).status, 403)
  assert.equal(
    (
      await call('/api/login', {
        origin: 'http://relay.example.test',
        body: { password: process.env.DESK_PASSWORD },
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await call('/api/login', {
        origin: 'https://evil.example',
        body: { password: process.env.DESK_PASSWORD },
      })
    ).status,
    403,
  )
  const health = await call('/health')
  assert.equal(health.status, 200)
  assert.match(health.headers.get('strict-transport-security'), /max-age=/i)
  const login = await call('/api/login', {
    origin: 'https://relay.example.test',
    body: { password: process.env.DESK_PASSWORD },
  })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie').join('; ')
  assert.match(cookie, /;\s*Secure/i)
  assert.match(cookie, /;\s*HttpOnly/i)
  assert.match(cookie, /SameSite=Strict/i)
  assert.equal((await call('/api/desk')).status, 401)
})

test('public origin rejects insecure or path-containing configuration', () => {
  for (const publicOrigin of [
    'http://relay.example.test',
    'https://relay.example.test/login',
    'https://u@relay.example.test',
  ]) {
    const db = new DatabaseSync(':memory:')
    try {
      assert.throws(() => createApp({ db, publicOrigin }), /PUBLIC_ORIGIN/)
    } finally {
      db.close()
    }
  }
})
