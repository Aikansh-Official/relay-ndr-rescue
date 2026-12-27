import { trialVoice, arm, cancel, eligible, runVoice } from './voice.js'
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { tick, record } from './flow.js'
import { dispatchChecks, expired } from './checks.js'
import { sandbox } from './tms.js'

const hash = (s) => createHash('sha256').update(s).digest('hex')
const localFile = '.private/pack/ndr_events.jsonl'
export function desk(
  app,
  {
    store,
    notices,
    open,
    message,
    busy,
    now,
    ai,
    db,
    worker,
    secureCookies = false,
  },
) {
  const { get, put, ids } = store
  const events = new Map()
  const pins = new Set()
  const key = worker ? null : process.env.TMS_API_KEY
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
  if (worker?.rows) {
    for (const row of worker.rows) events.set(row.id, row)
    for (const pin of worker.pins) pins.add(pin)
  } else if (!key && existsSync(localFile))
    readFileSync(localFile, 'utf8')
      .trim()
      .split('\n')
      .forEach((line) => insert(JSON.parse(line)))
  let sync = key ? 'Syncing' : 'Replay actions only'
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
  const voice = worker ? worker.voice : trialVoice(process.env)
  async function checkTimers() {
    for (const id of ids(prefix)) {
      if (voice) await runVoice({ voice, store, ref: id, busy, now })
      const item = get(id)
      if (
        ['accepted', 'ringing', 'in-progress', 'queued'].includes(item.voice) &&
        get('voice-receipt')?.polls < 4
      )
        await worker?.wake?.(now() + 30000)
      if (item.voice === 'scheduled' && voice) continue
      if (!busy.has(id) && tick(item, now())) put(id, item)
    }
  }
  if (worker) worker.tick = checkTimers
  else setInterval(checkTimers, 30000).unref()
  const root = '/api/desk'
  const tokens = worker?.tokens ?? new Map()
  const password = worker?.password ?? process.env.DESK_PASSWORD
  if (!worker?.demo)
    app.post(
      '/api/login',
      rateLimit({ limit: 12, windowMs: 60000 }),
      (req, res) => {
        if (
          !req.is('application/json') ||
          !password ||
          req.body?.password !== password
        )
          return res.sendStatus(401)
        const token = randomBytes(32).toString('hex')
        tokens.set(token, now() + 8 * 3600000)
        if (!worker) setTimeout(() => tokens.delete(token), 8 * 3600000).unref()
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
    if (!worker?.demo && !(tokens.get(token) > now()))
      return res.sendStatus(401)
    if (req.method === 'POST' && !req.is('application/json'))
      return res.sendStatus(415)
    if (req.path === '/logout' && req.method === 'POST') {
      if (worker?.demo) worker.logout()
      else tokens.delete(token)
      return res
        .clearCookie('desk', {
          sameSite: 'strict',
          httpOnly: true,
          secure: secureCookies,
        })
        .json({ ok: true })
    }
    next()
  })
  app.get(root + '/voice/status', async (req, res) => {
    if (!voice) return res.json({ available: false })
    try {
      const trial = await voice.allowed()
      res.json({ available: trial, reserved: !!get('voice-receipt') })
    } catch (error) {
      res.json({ available: false, providerStatus: error.status || 0 })
    }
  })
  function allChecks() {
    return ids('check-')
      .map(get)
      .filter((c) => !c.replaced)
      .map((c) => ({ ...c, expired: expired(c, now()) }))
      .sort((a, b) => b.created - a.created)
  }
  app.get(root + '/checks', (req, res) => res.json(allChecks()))
  app.get(root, async (req, res) => {
    if (worker?.demo) await checkTimers()
    const rows = []
    const active = new Set(ids(prefix))
    for (const { full, ...row } of events.values()) {
      const ref = prefix + row.id
      if (!notices.has(ref)) {
        const item = active.has(ref) ? get(ref) : null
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
      voiceEnabled: !!voice && !get('voice-receipt'),
      demo: !!worker?.demo,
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
  dispatchChecks(app, root, { store, db, now })
  app.get(root + '/:id', (req, res) => res.json(get(prefix + req.params.id)))
  app.post(root + '/:id', async (req, res) => {
    const e = events.get(req.params.id)
    if (!e) return res.sendStatus(404)
    const ref = prefix + e.id
    if (busy.has(ref)) return res.sendStatus(409)
    const { op, text, seen } = z
      .strictObject({
        op: z.enum([
          'voice',
          'cancelVoice',
          'start',
          'claim',
          'resume',
          'operator',
          'customer',
        ]),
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
    if (op === 'voice' || op === 'cancelVoice') {
      if (op === 'voice') {
        if (!voice || get('voice-receipt') || item.voice || !eligible(item))
          return res.sendStatus(409)
        arm(item, now())
      } else cancel(item, now())
      put(ref, item)
      if (op === 'voice') await worker?.wake?.(item.due + 1000)
      return res.json(item)
    }
    if (
      item.voice === 'scheduled' &&
      (op === 'claim' || (op === 'customer' && text))
    ) {
      cancel(item, now())
      put(ref, item)
    }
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
