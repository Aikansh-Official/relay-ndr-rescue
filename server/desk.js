import { readFileSync, existsSync } from 'node:fs'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { tick, record } from './flow.js'
import { sandbox } from './tms.js'
import { valid } from './intent.js'
const hash = (s) => createHash('sha256').update(s).digest('hex')
const order = z.strictObject({
  order: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/),
  date: z.string(),
  slot: z.enum(['morning', 'afternoon', 'evening']),
  cod: z.boolean(),
})
const answers = z.strictObject({
  available: z.boolean(),
  address: z.boolean(),
  payment: z.boolean(),
})
function expired(check, now) {
  return now - check.created >= 86400000 || !valid(check.date, now)
}
const localFile = '.private/pack/ndr_events.jsonl'
export function desk(
  app,
  { store, notices, open, message, busy, now, ai, db, secureCookies = false },
) {
  const { get, put, ids } = store
  const events = new Map()
  const pins = new Set()
  const key = process.env.TMS_API_KEY
  const mode = key ? 'Sandbox' : 'Pilot replay'
  function insert(e) {
    const id = hash(mode + e.awb).slice(0, 16)
    events.set(id, {
      id,
      brand: e.brand,
      awb: e.awb.slice(-5),
      city: e.address?.city,
      reason: e.reason_code,
      attempt: e.attempt_no,
      time: e.attempted_at,
      lang: e.customer?.preferred_language || 'en',
      full: e.awb,
    })
    if (e.address?.pincode) pins.add(String(e.address.pincode))
  }
  if (!key && existsSync(localFile))
    readFileSync(localFile, 'utf8')
      .trim()
      .split('\n')
      .forEach((line) => insert(JSON.parse(line)))
  let sync = key ? 'Syncing' : 'Local actions only'
  let page = 1,
    syncing = false
  async function poll() {
    if (syncing) return
    syncing = true
    try {
      const data = await sandbox(key).page(page)
      for (const e of data.rows) {
        if (!/^[\w-]{1,80}$/.test(e.awb)) continue
        insert(e)
        const ref = prefix + hash(mode + e.awb).slice(0, 16)
        if (!get(ref)) open(ref, e)
      }
      page = Number.isInteger(data.next) ? data.next : 1
      sync = 'Last page received ' + new Date().toISOString()
    } catch {
      sync = 'Sandbox unavailable · retry scheduled'
    } finally {
      syncing = false
    }
  }
  if (key) {
    poll()
    setInterval(poll, 6000).unref()
  }
  const prefix = 'desk-' + hash(key || mode).slice(0, 12) + '-'
  function checkTimers() {
    for (const id of ids(prefix)) {
      const item = get(id)
      if (!busy.has(id) && tick(item, now())) put(id, item)
    }
  }
  setInterval(checkTimers, 30000).unref()
  const root = '/api/desk'
  const tokens = new Map()
  app.post(
    '/api/login',
    rateLimit({ limit: 12, windowMs: 60000 }),
    (req, res) => {
      if (
        !req.is('application/json') ||
        !process.env.DESK_PASSWORD ||
        req.body?.password !== process.env.DESK_PASSWORD
      )
        return res.sendStatus(401)
      const token = randomBytes(32).toString('hex')
      tokens.set(token, now() + 8 * 3600000)
      setTimeout(() => tokens.delete(token), 8 * 3600000).unref()
      res
        .cookie('desk', token, {
          sameSite: 'strict',
          httpOnly: true,
          secure: secureCookies,
          maxAge: 8 * 3600000,
        })
        .json({ ok: true })
    },
  )
  app.use(root, (req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|; )desk=([0-9a-f]{64})/)?.[1]
    if (!(tokens.get(token) > now())) return res.sendStatus(401)
    if (req.method === 'POST' && !req.is('application/json'))
      return res.sendStatus(415)
    if (req.path === '/logout' && req.method === 'POST') {
      tokens.delete(token)
      return res.clearCookie('desk', { sameSite: 'strict', httpOnly: true, secure: secureCookies }).json({ ok: true })
    }
    next()
  })
  function allChecks() {
    return ids('check-')
      .map(get)
      .filter((c) => !c.replaced)
      .map((c) => ({ ...c, expired: expired(c, now()) }))
      .sort((a, b) => b.created - a.created)
  }
  app.get(root + '/checks', (req, res) => res.json(allChecks()))
  app.get(root, (req, res) => {
    const rows = []
    for (const { full, ...row } of events.values()) {
      const ref = prefix + row.id
      if (!notices.has(ref)) {
        const item = get(ref)
        notices.set(
          ref,
          item
            ? {
                state: item.state,
                action: item.action,
                started: item.started,
                finished: item.finished,
              }
            : null,
        )
      }
      const item = notices.get(ref)
      rows.push({
        ...row,
        state: item?.state || 'new',
        action: item?.action,
        started: item?.started,
        finished: item?.finished,
      })
    }
    const checks = allChecks()
    res.json({
      mode,
      sync,
      rows,
      checks,
      ai: ai?.available?.() ?? !!ai,
      usage:
        (ai?.available?.() ?? !!ai)
          ? db
              .prepare('SELECT sum(n) calls,sum(tokens) tokens FROM usage')
              .get()
          : null,
    })
  })
  app.get(root + '/manifest.csv', (req, res) => {
    const rows = ids('check-')
      .map(get)
      .filter((c) => c.state === 'Ready' && !c.replaced && !expired(c, now()))
    res
      .attachment('dispatch.csv')
      .type('text/csv')
      .send(
        [
          'order,date,slot,payment',
          ...rows.map((c) =>
            [c.order, c.date, c.slot, c.cod ? 'COD' : 'Prepaid'].join(','),
          ),
        ].join('\r\n'),
      )
  })
  app.post(root + '/checks/:id/recheck', (req, res) => {
    const old = get('check-' + z.uuid().parse(req.params.id))
    if (
      !old ||
      old.replaced ||
      (!expired(old, now()) && old.state !== 'Hold for review')
    )
      return res.sendStatus(409)
    const body = order.parse({ ...req.body, order: old.order })
    if (!valid(body.date, now()))
      return res.status(400).json({ error: 'Choose a valid new date.' })
    const check = {
      ...body,
      id: randomUUID(),
      created: now(),
      state: 'Awaiting customer',
    }
    db.exec('BEGIN')
    try {
      put('check-' + old.id, { ...old, replaced: check.id })
      put('check-' + check.id, check)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    res.json(check)
  })
  app.post(root + '/checks', (req, res) => {
    const body = order.parse(req.body)
    if (!valid(body.date, now()))
      return res
        .status(400)
        .json({ error: 'Choose today through +3 days, excluding Sundays.' })
    if (ids('check-').some((id) => get(id).order === body.order))
      return res.status(409).json({ error: 'Order already exists.' })
    const id = randomUUID()
    const check = { ...body, id, created: now(), state: 'Awaiting customer' }
    put('check-' + id, check)
    res.json(check)
  })
  app.use('/api/check', rateLimit({ limit: 50, windowMs: 60000 }))
  app.all('/api/check/:id', (req, res) => {
    const id = 'check-' + z.uuid().parse(req.params.id)
    const check = get(id)
    if (!check || check.replaced || expired(check, now()))
      return res.sendStatus(404)
    if (req.method === 'POST') {
      if (check.answers) return res.sendStatus(409)
      check.answers = answers.parse(req.body)
      const a = check.answers
      check.flags = [
        !a.available && 'Change slot',
        !a.address && 'Correct address',
        check.cod && !a.payment && 'Arrange payment',
      ].filter(Boolean)
      check.state = check.flags.length ? 'Hold for review' : 'Ready'
      put(id, check)
    }
    res.json({
      date: check.date,
      slot: check.slot,
      cod: check.cod,
      state: check.state,
      flags: check.flags,
    })
  })
  app.get(root + '/:id', (req, res) => res.json(get(prefix + req.params.id)))
  app.post(root + '/:id', async (req, res) => {
    const e = events.get(req.params.id)
    if (!e) return res.sendStatus(404)
    const ref = prefix + e.id
    if (busy.has(ref)) return res.sendStatus(409)
    const { op, text, seen } = z
      .strictObject({
        op: z.enum(['start', 'claim', 'resume', 'operator', 'customer']),
        text: z.string().trim().min(1).max(600).optional(),
        seen: z.uuid().nullable().optional(),
      })
      .parse(req.body)
    const event = {
      address: { city: e.city },
      reason_code: e.reason,
      customer: { preferred_language: e.lang },
    }
    const simulate = async (action, plan, id) =>
      put('sim-' + ref + action, { plan, id })
    const api = key
      ? sandbox(key, e.full)
      : {
          pin: async (pin) => pins.has(pin),
          book: (plan, id) => simulate('reattempt', plan, id),
          write: simulate,
          verified: async (plan, action) =>
            JSON.stringify(get('sim-' + ref + action)?.plan) ===
            JSON.stringify(plan),
        }
    let item = get(ref)
    if (op === 'start' && !item) {
      if (key && !(await api.open())) return res.sendStatus(404)
      item = open(ref, event)
    }
    if (!item) return res.sendStatus(409)
    if (op === 'customer' && text) await message({ ref, api, seen }, text)
    else if (op !== 'start') {
      if (['stopped', 'done', 'pending', 'closed'].includes(item.state))
        return res.sendStatus(409)
      if (op === 'claim') {
        item.before = item.state
        item.state = 'human'
        item.due = null
        record(item, 'system', 'Desk took over', now())
      } else if (op === 'resume' && item.state === 'human') {
        item.state = 'asking'
        item.plan = null
        record(item, 'system', 'Automation resumed', now())
      } else if (
        op === 'operator' &&
        item.state === 'human' &&
        text &&
        !/refund|discount|free delivery|otp|password/i.test(text)
      )
        record(item, 'operator', text, now())
      else return res.sendStatus(409)
      put(ref, item)
    }
    res.json(get(ref))
  })
}
