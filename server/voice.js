import { record } from './flow.js'

// Twilio fetches the same public instructions for every synthetic call.
export const reminderXml =
  '<Response><Say>This is a Relay delivery test. We could not reach you about your delivery. Please open your delivery chat to choose another time or ask for help. Thank you.</Say><Hangup/></Response>'

export function trialVoice(env) {
  const {
    TWILIO_ACCOUNT_SID: sid,
    TWILIO_AUTH_TOKEN: token,
    TWILIO_FROM: from,
    TWILIO_TEST_TO: to,
  } = env
  const phone = /^\+[1-9]\d{7,14}$/
  if (
    !/^AC[a-f0-9]{32}$/i.test(sid) ||
    !token ||
    !phone.test(from) ||
    !phone.test(to) ||
    from === to
  )
    return null
  const base = 'https://api.twilio.com/2010-04-01/Accounts/' + sid
  async function request(path, body) {
    const headers = {
      Authorization:
        'Basic ' + Buffer.from(sid + ':' + token).toString('base64'),
    }
    const r = await fetch(base + path + '.json', {
      method: body ? 'POST' : 'GET',
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok)
      throw Object.assign(Error('Voice provider unavailable'), {
        status: r.status,
      })
    return r.json()
  }
  return {
    async allowed() {
      const account = await request('')
      return (
        account.sid === sid &&
        account.type === 'Trial' &&
        account.status === 'active'
      )
    },
    async call() {
      const result = await request(
        '/Calls',
        new URLSearchParams({
          From: from,
          To: to,
          Url: 'https://relay-ndr-rescue.aikanshkatiyar.workers.dev/voice.xml',
        }),
      )
      if (!/^CA[a-f0-9]{32}$/i.test(result.sid))
        throw Error('Missing call receipt')
      return result.sid
    },
    async status(id) {
      return (await request('/Calls/' + id)).status
    },
  }
}
export function eligible(item) {
  return (
    item?.state === 'asking' &&
    !!item.due &&
    !item.reminded &&
    !item.history.some((m) => m.who === 'customer')
  )
}
export function arm(item, now) {
  item.voice = 'scheduled'
  item.originalDue = item.due
  item.due = Math.min(item.due, now + 60000)
  record(item, 'system', 'Trial voice reminder scheduled', now)
}
export function cancel(item, now) {
  if (item.voice !== 'scheduled') return
  item.voice = 'cancelled'
  item.due = item.originalDue
  record(item, 'system', 'Voice reminder cancelled', now)
}

// Reserve the single pilot call before network I/O. A timeout never triggers a redial.
export async function runVoice({ voice, store, ref, busy, now }) {
  let item = store.get(ref)
  if (!item || !voice || busy.has(ref)) return
  const receipt = store.get('voice-receipt')
  if (
    receipt?.ref === ref &&
    receipt.sid &&
    receipt.polls < 4 &&
    ['accepted', 'queued', 'ringing', 'in-progress'].includes(item.voice)
  ) {
    store.put('voice-receipt', { ...receipt, polls: receipt.polls + 1 })
    const status = await voice.status(receipt.sid).catch(() => null)
    item = store.get(ref)
    if (
      [
        'completed',
        'failed',
        'busy',
        'no-answer',
        'canceled',
        'ringing',
        'in-progress',
      ].includes(status) &&
      status !== item.voice
    ) {
      item.voice = status
      record(item, 'system', 'Twilio call · ' + status, now())
      store.put(ref, item)
    }
    return
  }
  if (!eligible(item) || item.voice !== 'scheduled' || item.due > now()) return
  const allowed = await voice.allowed().catch(() => false)
  item = store.get(ref)
  if (!eligible(item) || item.voice !== 'scheduled' || busy.has(ref)) return
  if (!allowed || store.get('voice-receipt') || now() - item.due > 600000) {
    cancel(item, now())
    record(
      item,
      'system',
      'Voice unavailable · normal reminder restored',
      now(),
    )
    store.put(ref, item)
    return
  }
  store.put('voice-receipt', { ref })
  item.voice = 'unverified'
  item.reminded = true
  item.due = now() + 3600000
  record(item, 'system', 'Voice attempt reserved', now())
  store.put(ref, item)
  const sid = await voice.call().catch(() => null)
  item = store.get(ref)
  if (sid) {
    store.put('voice-receipt', { ref, sid, polls: 0 })
    item.voice = 'accepted'
  }
  record(
    item,
    'system',
    sid
      ? 'Twilio accepted request · delivery unverified'
      : 'Call unverified · no automatic retry',
    now(),
  )
  store.put(ref, item)
}
