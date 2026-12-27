import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../server/flow.js'
import { arm, cancel, trialVoice, runVoice } from '../server/voice.js'
function setup() {
  const item = initial({ reason_code: 'ADDRESS_ISSUE' }, 0)
  arm(item, 0)
  const store = new Map([['case', item]])
  store.put = store.set
  return {
    ref: 'case',
    item,
    store,
    now: () => 61000,
    busy: new Set(),
    voice: { allowed: async () => true },
  }
}
test('trial reminder is reserved once even when the response disappears', async () => {
  const options = setup()
  let calls = 0
  options.voice.call = async () => {
    calls++
    throw Error('lost')
  }
  await Promise.all([runVoice(options), runVoice(options)])
  await runVoice(options)
  assert.equal(calls, 1)
  assert.equal(options.item.voice, 'unverified')
})
test('STOP, takeover, reply and cancellation suppress the trial call', async () => {
  for (const change of [
    (i) => (i.state = 'stopped'),
    (i) => (i.state = 'human'),
    (i) => (i.due = null),
    (i) => cancel(i, 5),
  ]) {
    const options = setup()
    options.voice.allowed = async () => {
      change(options.item)
      return true
    }
    await runVoice(options)
    assert.equal(options.store.has('voice-receipt'), false)
  }
})
test('trial guard refuses paid accounts and checks completion separately', async (t) => {
  const sid = 'AC' + '1'.repeat(32)
  let type = 'Full'
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.endsWith(sid + '.json'))
      return Response.json({ sid, type, status: 'active' })
    if (opts.method === 'POST') {
      assert.equal(opts.body.get('To'), '+12025550101')
      assert.equal(
        opts.body.get('Url'),
        'https://relay-ndr-rescue.aikanshkatiyar.workers.dev/voice.xml',
      )
      assert.deepEqual([...opts.body.keys()].sort(), ['From', 'To', 'Url'])
      return Response.json({ sid: 'CA' + '2'.repeat(32) })
    }
    return Response.json({ status: 'completed' })
  })
  const voice = trialVoice({
    TWILIO_ACCOUNT_SID: sid,
    TWILIO_AUTH_TOKEN: 'test',
    TWILIO_FROM: '+12025550100',
    TWILIO_TEST_TO: '+12025550101',
  })
  assert.equal(await voice.allowed(), false)
  type = 'Trial'
  const options = { ...setup(), voice }
  await runVoice(options)
  assert.equal(options.item.voice, 'accepted')
  await runVoice(options)
  assert.equal(options.item.voice, 'completed')
})
test('public voice script accepts provider POST and never echoes caller data', async (t) => {
  const { createApp } = await import('../server/app.js')
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  const server = createApp({ db }).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  t.after(() => {
    server.close()
    db.close()
  })
  const url = 'http://127.0.0.1:' + server.address().port + '/voice.xml'
  const res = await fetch(url, {
    method: 'POST',
    body: new URLSearchParams({ From: 'sensitive-test' }),
  })
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /xml/)
  const body = await res.text()
  assert.match(body, /^<Response><Say>.*<\/Say><Hangup\/><\/Response>$/)
  assert.doesNotMatch(body, /sensitive-test/)
  assert.equal((await fetch(url, { method: 'PUT' })).status, 405)
})
