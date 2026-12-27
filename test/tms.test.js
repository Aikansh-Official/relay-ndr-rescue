import test from 'node:test'
import assert from 'node:assert/strict'
import { sandbox } from '../server/tms.js'

test('adapter sends operation identity and requires exactly one matching event', async (t) => {
  const plan = { date: '2026-12-28', slot: 'morning' }
  const timeline = []
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return Response.json({ awb: 'A1', timeline })
  })
  const api = sandbox('test', 'A1')
  await api.book(plan, 'op1')
  assert.equal(calls[0].options.headers['Idempotency-Key'], 'op1')
  assert.equal(calls[0].options.redirect, 'manual')
  assert.equal(await api.verified(plan), false)
  timeline.push({ type: 'reattempt', payload: plan })
  assert.equal(await api.verified(plan), true)
  assert.equal(await api.verified({ ...plan, slot: 'evening' }), false)
  timeline.push(timeline[0])
  assert.equal(await api.verified(plan), false)
  assert.equal(calls[1].options.method, 'GET')
})
test('read backoff and pagination, long Retry-After blocks same-key requests', async (t) => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    count++
    if (count === 1) return new Response(null, { status: 500 })
    if (count === 2)
      return Response.json({ items: [{ awb: 'B' }], next_page: 2 })
    assert.match(url, /page=2/)
    return new Response(null, { status: 429, headers: { 'retry-after': '90' } })
  })
  const client = sandbox('tenant2', 'B')
  assert.deepEqual(await client.page(1), { rows: [{ awb: 'B' }], next: 2 })
  await assert.rejects(client.page(2))
  await assert.rejects(sandbox('tenant2', 'C').open())
  assert.equal(count, 3)
})
test('a dropped POST retries with the original identity', async (t) => {
  const ids = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    ids.push(opts.headers['Idempotency-Key'])
    if (ids.length === 1) throw Error('network')
    return Response.json({})
  })
  await sandbox('tenant3', 'A').book(
    { date: '2026-12-28', slot: 'morning' },
    'stable-operation',
  )
  assert.deepEqual(ids, ['stable-operation', 'stable-operation'])
})
test('sandbox schedule requires the exact next attempt and a single matching timeline row', async (t) => {
  const plan = { date: '2026-12-28', slot: 'morning' }
  const data = {
    awb: 'T1',
    status: 'REATTEMPT_SCHEDULED',
    next_attempt: plan,
    timeline: [
      { event: 'DELIVERY_FAILED' },
      {
        event: 'REATTEMPT_SCHEDULED',
        detail: '2026-12-28 morning: Customer confirmed',
      },
    ],
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  const api = sandbox('test-schedule', 'T1')
  assert.equal(await api.verified(plan), true)
  assert.equal(await api.verified({ ...plan, slot: 'evening' }), false)
  data.timeline.push(data.timeline[1])
  assert.equal(await api.verified(plan), false)
})
