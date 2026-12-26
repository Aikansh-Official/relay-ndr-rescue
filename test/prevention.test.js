import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../server/app.js'
import { sanitize } from '../server/ai.js'
import { randomUUID, randomBytes } from 'node:crypto'
import { tick, initial, handle } from '../server/flow.js'
import { storage } from '../server/store.js'

test('dispatch requires affirmative answers, rejects replay and expires on time', async (t) => {
  delete process.env.TMS_API_KEY
  process.env.DESK_PASSWORD = randomUUID()
  let time = Date.parse('2026-12-21T04:00:00Z')
  const app = createApp({
    db: new DatabaseSync(':memory:'),
    consoleEnabled: true,
    now: () => time,
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  t.after(() => server.close())
  let cookie = ''
  const call = (path, body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', cookie },
      body: body ? JSON.stringify(body) : undefined,
    })
  assert.equal((await call('desk')).status, 401)
  assert.equal((await call('login', { password: 'wrong' })).status, 401)
  async function login() {
    const r = await call('login', { password: process.env.DESK_PASSWORD })
    cookie = r.headers.get('set-cookie').split(';')[0]
  }
  await login()
  const order = {
    order: 'TEST-12',
    date: '2026-12-22',
    slot: 'morning',
    cod: true,
  }
  const c = await (await call('desk/checks', order)).json()
  assert.equal((await call('desk/checks', order)).status, 409)
  assert.equal((await call('desk/checks')).status, 200)
  const ready = { available: true, address: true, payment: true }
  const manifest = async () => (await call('desk/manifest.csv')).text()
  assert.doesNotMatch(await manifest(), /TEST-12/)
  assert.equal(
    (
      await call('check/' + c.id, { ...ready, payment: false }).then((r) =>
        r.json(),
      )
    ).state,
    'Hold for review',
  )
  assert.equal((await call('check/' + c.id, ready)).status, 409)
  assert.doesNotMatch(await manifest(), /TEST-12/)
  const next = await (
    await call('desk/checks/' + c.id + '/recheck', order)
  ).json()
  assert.equal((await call('check/' + c.id)).status, 404)
  assert.equal(
    (await call('check/' + next.id, ready).then((r) => r.json())).state,
    'Ready',
  )
  assert.match(await manifest(), /TEST-12/)
  time += 86400000
  await login()
  assert.doesNotMatch(await manifest(), /TEST-12/)
})
test('private content never enters provider vocabulary', () => {
  for (const raw of [
    '9876543210',
    '21 West Street',
    'test@example.com',
    'housing sector',
  ])
    assert.equal(sanitize(raw), '')
  assert.equal(sanitize('Natalie wants delivery tomorrow'), 'delivery tomorrow')
})
test('one reminder then desk ownership', () => {
  const item = initial({ reason_code: 'ADDRESS_ISSUE' }, 0)
  assert.equal(tick(item, 1), false)
  tick(item, 1800000)
  tick(item, 5400000)
  assert.equal(item.state, 'human')
  assert.equal(tick(item, 9000000), false)
  assert.equal(item.history.filter((x) => x.who === 'agent').length, 1)
})
test('restart with same local key can resume encrypted pending operation', () => {
  const db = new DatabaseSync(':memory:')
  const key = randomBytes(32)
  storage(db, key).put('abc', { operation: 'example', state: 'pending' })
  assert.equal(storage(db, key).get('abc').operation, 'example')
  assert.throws(() => storage(db).get('abc'))
})
test('model proposal requires consent and unsupported dates are rejected', async () => {
  let writes = 0
  const session = {
    api: { book: async () => writes++, verified: async () => true },
  }
  const item = initial({ reason_code: 'CUSTOMER_NOT_REACHABLE' }, 0)
  const run = (raw, day) =>
    handle({
      item,
      raw,
      session,
      now: 0,
      save: () => {},
      current: () => item,
      ai: async () => ({ action: 'reattempt', slot: 'morning', day }),
    })
  await run('come back later', 6)
  assert.equal(item.state, 'asking')
  await run('come back later', 1)
  assert.equal(item.state, 'confirm')
  assert.equal(writes, 0)
  await run('yes')
  assert.equal(writes, 1)
})
test('Gemini adapter excludes private text and rejects unsupported actions', async (t) => {
  const { provider } = await import('../server/ai.js')
  process.env.GEMINI_API_KEY = 'fixture'
  const ai = provider(new DatabaseSync(':memory:'))
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.body)
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  action: 'grant_discount',
                  day: 0,
                  slot: 'morning',
                }),
              },
            ],
          },
        },
      ],
    })
  })
  assert.equal(await ai('21 Lake Street', Date.now()), null)
  await assert.rejects(ai('Natalie delivery tomorrow', Date.now()))
  assert.equal(calls.length, 1)
  assert.doesNotMatch(calls[0], /Natalie|Lake Street|fixture/)
})
