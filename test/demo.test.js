import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../server/app.js'

test('public replay isolates visitors, customer links, operator and providers', async (t) => {
  const db = new DatabaseSync(':memory:')
  let time = Date.parse('2026-12-28T01:00:00Z')
  let calls = 0
  const provider = () => {
    calls++
    throw Error('unexpected provider call')
  }
  db.exec('CREATE TABLE usage(n INTEGER,tokens INTEGER)')
  const worker = {
    password: 'private-test',
    rows: [{ id: 'abc', reason: 'CUSTOMER_NOT_REACHABLE', lang: 'en' }],
    pins: [],
    voice: { allowed: provider },
  }
  const server = createApp({
    db,
    worker,
    now: () => time,
    ai: provider,
    consoleEnabled: true,
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => {
    server.close()
    db.close()
  })
  const request = (cookie, path, body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      headers: { cookie, 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    })
  const login = async (password = 'relay-demo') =>
    (await request('', 'login', { password })).headers
      .get('set-cookie')
      .split(';')[0]
  const first = await login(),
    second = await login(),
    operator = await login('private-test')
  const desk = async (cookie) => (await request(cookie, 'desk')).json()
  assert.equal((await desk(first)).demo, true)
  assert.equal((await desk(first)).ai, false)
  assert.equal((await desk(operator)).demo, false)
  assert.equal((await request(first, 'desk/abc', { op: 'start' })).status, 200)
  assert.equal((await request(first, 'desk/abc', { op: 'voice' })).status, 409)
  assert.deepEqual(await (await request(first, 'desk/voice/status')).json(), {
    available: false,
  })
  await request(first, 'desk/abc', {
    op: 'customer',
    text: 'something unclear',
  })
  assert.equal(calls, 0)
  const check = await (
    await request(first, 'desk/checks', {
      order: 'TEST123',
      slot: 'morning',
      date: '2026-12-29',
      cod: true,
    })
  ).json()
  const path = 'check/' + check.id
  assert.equal(
    (await request('', path, { available: true, address: true, payment: true }))
      .status,
    200,
  )
  assert.match(
    await (await request(first, 'desk/manifest.csv')).text(),
    /TEST123/,
  )
  for (const user of [second, operator]) {
    const data = await desk(user)
    assert.equal(data.rows[0].state, 'new')
    assert.equal(data.checks.length, 0)
    assert.doesNotMatch(
      await (await request(user, 'desk/manifest.csv')).text(),
      /TEST123/,
    )
  }
  assert.equal((await request(first, 'desk/logout', {})).status, 200)
  assert.equal((await request('', path)).status, 404)
  assert.equal((await request(first, 'desk')).status, 401)
  time += 8 * 3600000
  assert.equal((await request(second, 'desk')).status, 401)
})
