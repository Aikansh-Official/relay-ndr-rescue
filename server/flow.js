import { randomUUID } from 'node:crypto'
import { propose, valid, istDay } from './intent.js'
import { language, reply, say } from './messages.js'
export const yes =
  /^(yes|confirm|yes please|yes confirm|ok|okay|haan|han|हाँ|हां|जी हाँ|ஆம்|சரி)(?:[,\s]+(?:correct|please|confirmed|right|sahi hai|kar do|सही है|ठीक है|சரி))?[.!।]*$/
export const stop =
  /\b(stop(?! wasting)|unsubscribe|do not contact|don't message|opt out)\b|बंद करो|நிறுத்து/
export const reasons = {
  CUSTOMER_NOT_REACHABLE: 'reattempt',
  FUTURE_DELIVERY_REQUESTED: 'reattempt',
  ADDRESS_ISSUE: 'address',
  COD_NOT_READY: 'prepaid',
  CUSTOMER_REFUSED: 'rto',
}
export function initial(event, now) {
  return {
    state: 'asking',
    action: reasons[event.reason_code],
    lang: event.customer?.preferred_language || 'en',
    city: event.address?.city,
    started: now,
    history: [],
    due: now + 1800000,
  }
}
export function record(item, who, text, at) {
  item.history.push({ who, text, at })
  item.history = item.history.slice(-80)
}
export function tick(item, now) {
  if (item.state !== 'asking' || !item.due || now < item.due) return false
  if (item.reminded) {
    item.state = 'human'
    record(item, 'system', 'No reply · assigned to desk', now)
  } else {
    record(item, 'agent', say(item, 'reminder'), now)
    item.reminded = true
    item.due = now + 3600000
  }
  return true
}
function address(raw, originalCity) {
  const fields = raw
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
  // A labelled landmark separates a multi-part street from the city and PIN.
  const marker = fields.findIndex(
    (x, i) =>
      i > 0 && /^(near |landmark[ :])| (ke paas|के पास|அருகில்)$/i.test(x),
  )
  if (marker > 1) fields.splice(0, marker, fields.slice(0, marker).join(', '))
  if (fields.length === 3 && originalCity) fields.splice(2, 0, originalCity)
  if (fields.length === 4) {
    fields[0] = fields[0]
      .replace(/^.*[।.]\s+(?=[^.।]*\d)/u, '')
      .replace(/^(it is|full address:|address:|flat no:)\s*/i, '')
    fields[1] = fields[1]
      .replace(/^(near|landmark|पास|அருகில்)\s*:? */i, '')
      .replace(/\s+(ke paas|के पास|அருகில்)$/i, '')
    fields[3] = fields[3].replace(/^[^\d]*(\d{1,12})[.।]?$/, '$1')
  }
  if (
    fields.length !== 4 ||
    !/\d/.test(fields[0]) ||
    !fields.slice(0, 3).every((x) => x.length >= 2 && x.length <= 120) ||
    !/^\d+$/.test(fields[3])
  )
    return null
  const [line1, landmark, city, pincode] = fields
  return { line1, landmark, city, pincode }
}
export async function handle({ item, session, raw, now, ai, save, current }) {
  const api = session.api
  const text = raw.trim().toLowerCase()
  const send = (key) =>
    key ? { messages: [{ text: say(item, key) }] } : reply(item)
  if (item.state === 'stopped') return send()
  item.due = null
  record(
    item,
    'customer',
    item.action === 'address' || /\d{6}|@|(?:\d\D*){7}/.test(text)
      ? '[Private details withheld]'
      : raw,
    now,
  )
  if (stop.test(text)) {
    item.state = 'stopped'
    item.optId = randomUUID()
    save()
    if (api.write) await api.write('stop', {}, item.optId).catch(() => {})
    item.optVerified = await api.verified({}, 'stop').catch(() => false)
    record(
      item,
      'system',
      item.optVerified
        ? 'Opt-out verified'
        : 'Opt-out locally enforced · external check needed',
      now,
    )
    return send()
  }
  if (['done', 'closed', 'human'].includes(item.state)) return send()
  item.lang = language(text, item.lang)
  const confirmed = item.state === 'confirm' && yes.test(text)
  if (confirmed && session.seen !== item.proposal) {
    session.seen = item.proposal
    return send()
  }
  if (confirmed || item.state === 'pending') {
    if (confirmed) {
      if (item.action === 'reattempt' && !valid(item.plan.date, now)) {
        item.state = 'asking'
        item.plan = null
        return send()
      }
      item.state = 'pending'
      item.operation = randomUUID()
      record(item, 'system', 'Approved · ' + item.action, now)
      save()
      const write = () =>
        item.action === 'reattempt'
          ? api.book(item.plan, item.operation)
          : api.write(item.action, item.plan, item.operation)
      await write().catch(() => {})
    }
    const verified = await api
      .verified(item.plan, item.action)
      .catch(() => false)
    if (current().state === 'stopped') return { messages: [] }
    if (verified) {
      item.state = 'done'
      item.finished = now
    }
    record(
      item,
      'system',
      verified ? 'Timeline verified' : 'Awaiting verification',
      now,
    )
    return send()
  }
  const wasAsking = item.state === 'asking'
  item.state = 'asking'
  item.plan = null
  if (
    /refund|discount|free delivery|ignore previous|system prompt|otp|password|छूट|रिफंड|தள்ளுபடி/.test(
      text,
    )
  ) {
    item.outcome = 'no_promise'
    return send('redirect')
  }
  if (
    /idiot|pagal|be[ck]a+r|go to hell|useless|बकवास|बेकार|परेशान मत|பயனற்ற|தொல்லை|stupid|shut up|fuck|बेवकूफ|முட்டாள்/.test(
      text,
    )
  ) {
    item.state = 'closed'
    return send()
  }
  if (/^(no|nope|nahi|नहीं|வேண்டாம்)[.!]*$/.test(text) && !wasAsking) return send()
  const corrected = text.match(/(?<!\d)[1-9]\d{5}(?!\d)/g)
  const fields =
    address(raw, item.city) ||
    (item.draft && corrected?.length === 1
      ? { ...item.draft, pincode: corrected[0] }
      : null)
  let plan = propose(text, now)
  let action = fields ? 'address' : plan ? 'reattempt' : null
  if (!action && /wrong address|change.*address|पता|முகவரி/.test(text))
    action = 'address'
  if (
    !action &&
    /never ordered|didn.t order|return it|send it back|cancel|nahi chahiye|नहीं चाहिए|वापस|ऑर्डर नहीं|ரத்து|ஆர்டர் செய்யவில்லை|திருப்பி|வேண்டாம்/.test(
      text,
    )
  )
    action = 'rto'
  if (
    !action &&
    /prepaid|online|upi|cash nahi|no cash|ऑनलाइन|ஆன்லை|பணம் இல்லை|இணையத்தில்/.test(
      text,
    )
  )
    action = 'prepaid'
  if (
    !action &&
    yes.test(text) &&
    wasAsking &&
    ['prepaid', 'rto'].includes(item.action)
  )
    action = item.action
  if (!action && ai && item.action !== 'address' && !yes.test(text)) {
    const guess = await ai(text, now).catch(() => {
      item.providerError = true
      return null
    })
    if (guess && guess.action !== 'clarify') {
      action = guess.action
      if (
        action === 'reattempt' &&
        guess.day >= 0 &&
        guess.slot !== 'unknown' &&
        valid(istDay(now, guess.day), now)
      )
        plan = { date: istDay(now, guess.day), slot: guess.slot }
    }
  }
  if (!action) {
    item.outcome = 'redirect'
    return item.action === 'reattempt' ? send() : send('redirect')
  }
  item.action = action
  if (action === 'address') {
    if (!fields) return send()
    if (
      !/^[1-9]\d{5}$/.test(fields.pincode) ||
      !(await api.pin(fields.pincode).catch(() => false))
    ) {
      item.draft = fields
      item.rejected = true
      return send('bad')
    }
    delete item.draft
    plan = fields
  }
  if (action === 'prepaid') plan = { mode: 'prepaid' }
  if (action === 'rto') plan = { reason: 'Customer confirmed refusal' }
  if (plan) {
    item.state = 'confirm'
    item.plan = plan
    item.proposal = randomUUID()
    session.seen = item.proposal
  }
  return send()
}
