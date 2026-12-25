import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../server/app.js'
import { propose } from '../server/intent.js'

const now = Date.parse('2026-12-25T20:00:00Z') // Saturday in India
test('IST, Sunday, range, ambiguous slots and four languages', () => {
  for (const text of ['today morning', 'aaj subah', 'आज सुबह', 'இன்று காலை'])
    assert.deepEqual(propose(text, now), {
      date: '2026-12-26',
      slot: 'morning',
    })
  for (const text of [
    'tomorrow evening',
    '2026-12-30 morning',
    'today morning evening',
    'not today morning',
    'today midnight',
  ])
    assert.equal(propose(text, now), null)
})

async function setup(t, verified = true) {
  const db = new DatabaseSync(':memory:')
  const writes = []
  const connect = (key, awb) => ({
    open: async () =>
      key === 'test' && awb === 'A1'
        ? { awb, reason_code: 'CUSTOMER_NOT_REACHABLE' }
        : null,
    async book(plan, id) {
      writes.push({ plan, id })
      throw Error('response lost')
    },
    verified: async () => verified && writes.length === 1,
  })
  const server = createApp({
    db,
    connect,
    enabled: true,
    now: () => now,
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => {
    server.close()
    db.close()
  })
  const post = (body, path = '') =>
    fetch(
      'http://127.0.0.1:' +
        server.address().port +
        '/api/eval/conversations' +
        path,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
  const open = async () => {
    const response = await post({ awb: 'A1', tms_api_key: 'test' })
    const { conversation_id, messages } = await response.json()
    assert.ok(messages[0].text)
    return async (text) =>
      (await post({ text }, '/' + conversation_id + '/messages')).json()
  }
  return { post, writes, open, send: await open() }
}

test('lost response, verified once, duplicate confirmation', async (t) => {
  const { send, writes } = await setup(t)
  await send('yes')
  assert.match((await send('आज सुबह')).messages[0].text, /2026-12-26/)
  assert.equal(writes.length, 0)
  assert.match((await send('हाँ')).messages[0].text, /बदल/)
  await send('हाँ')
  assert.equal(writes.length, 1)
  assert.ok(writes[0].id)
})
test('uncertain outcome stays pending', async (t) => {
  const { send, writes } = await setup(t, false)
  await send('today morning')
  for (let i = 0; i < 2; i++)
    assert.match((await send('yes')).messages[0].text, /unverified/)
  assert.equal(writes.length, 1)
})
test('wrong key, invalid path, changed mind and STOP', async (t) => {
  const { post, send, writes } = await setup(t)
  assert.equal((await post({ awb: 'A1', tms_api_key: 'wrong' })).status, 404)
  assert.equal((await post({ awb: '../', tms_api_key: 'test' })).status, 400)
  await send('today morning')
  await send('no')
  await send('yes')
  await send('today morning')
  await send('STOP')
  assert.deepEqual(await send('yes'), { messages: [] })
  assert.equal(writes.length, 0)
})
test('a different chat cannot silently replace the proposal being confirmed', async (t) => {
  const { send, open, writes } = await setup(t)
  const other = await open()
  await send('today morning')
  await other('today evening')
  assert.match((await send('yes')).messages[0].text, /evening/)
  assert.equal(writes.length, 0)
})
