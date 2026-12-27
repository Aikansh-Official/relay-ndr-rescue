import { reminderXml } from './voice.js'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { createHash, randomUUID } from 'node:crypto'
import { sandbox } from './tms.js'
import { storage } from './store.js'
import { mountDemo } from './demo.js'
import { desk } from './desk.js'
import { handle, initial, record, stop, reasons } from './flow.js'
import { reply } from './messages.js'

const start = z.strictObject({
  awb: z.string().regex(/^[\w-]{1,80}$/),
  tms_api_key: z.string().regex(/^[!-~]{1,512}$/),
})
const turn = z.strictObject({ text: z.string().trim().min(1).max(600) })
export function createApp({
  db,
  enabled = false,
  connect = sandbox,
  now = Date.now,
  secret,
  ai,
  consoleEnabled = false,
  publicOrigin,
  worker,
}) {
  const origin = publicOrigin ? new URL(publicOrigin) : null
  if (
    origin &&
    (origin.protocol !== 'https:' ||
      origin.username ||
      origin.password ||
      origin.pathname !== '/' ||
      origin.search ||
      origin.hash)
  )
    throw Error('PUBLIC_ORIGIN must be an HTTPS origin without a path')
  const app = express()
  if (worker) app.set('trust proxy', 1)
  app.use(
    helmet({
      strictTransportSecurity: origin
        ? { maxAge: 15552000, includeSubDomains: false }
        : false,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  )
  app.use((req, res, next) => {
    const hostAllowed = origin
      ? req.headers.host?.toLowerCase() === origin.host.toLowerCase()
      : ['localhost', '127.0.0.1'].includes(req.hostname)
    const expectedOrigin = origin?.origin ?? 'http://' + req.headers.host
    if (
      !hostAllowed ||
      (req.headers.origin && req.headers.origin !== expectedOrigin)
    )
      return res.sendStatus(403)
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.all('/voice.xml', (req, res) => {
    if (!['POST', 'GET', 'HEAD'].includes(req.method))
      return res.sendStatus(405)
    res.type('text/xml').send(reminderXml)
  })
  app.get('/health', (_, res) => res.json({ ok: true, revision: 'demo-1' }))
  app.use(
    '/api',
    rateLimit({ limit: 180, windowMs: 60000 }),
    express.json({ limit: '5kb' }),
  )
  const store = storage(db, secret)
  function conversations(store, ai) {
    const notices = new Map()
    const saveRecord = (ref, item) => {
      store.put(ref, item)
      if (ref.startsWith('desk-'))
        notices.set(ref, {
          state: item.state,
          action: item.action,
          started: item.started,
          finished: item.finished,
        })
    }
    const { get } = store
    const put = saveRecord
    const busy = new Set()
    function open(ref, event) {
      let item = get(ref)
      if (!item) {
        item = initial(event, now())
        record(item, 'agent', reply(item).messages[0].text, now())
        put(ref, item)
      }
      return item
    }
    async function message(session, raw) {
      const { ref } = session
      const item = get(ref)
      const interrupt = stop.test(raw.toLowerCase())
      if (busy.has(ref) && !interrupt)
        throw Object.assign(Error(), { status: 409 })
      if (!interrupt) busy.add(ref)
      const current = () => get(ref)
      const save = () => put(ref, item)
      try {
        const output = await handle({
          item,
          session,
          raw,
          now: now(),
          ai,
          save,
          current,
        })
        if (!interrupt && current().state === 'stopped') return { messages: [] }
        for (const m of output.messages) record(item, 'agent', m.text, now())
        save()
        return output
      } finally {
        if (!interrupt) busy.delete(ref)
      }
    }
    return {
      store: { ...store, put },
      notices,
      open,
      message,
      busy,
      now,
      ai,
      db,
      secureCookies: Boolean(origin),
    }
  }
  if (consoleEnabled) {
    app.use('/api/check', rateLimit({ limit: 50, windowMs: 60000 }))
    app.get('/api/desk/voice/status', rateLimit({ limit: 6, windowMs: 60000 }))
    mountDemo(app, {
      db,
      store,
      worker,
      now,
      secure: Boolean(origin),
      mountDesk: (router, scoped, replay) =>
        desk(router, { ...conversations(scoped), worker: replay }),
    })
    desk(app, { ...conversations(store, ai), worker })
    if (!worker) app.use(express.static('dist', { dotfiles: 'deny' }))
  }
  if (enabled) {
    const { open, message } = conversations(store, ai)
    const root = '/api/eval/conversations'
    const sessions = worker?.sessions ?? new Map()
    app.post(root, async (req, res) => {
      const { awb, tms_api_key: key } = start.parse(req.body)
      res.locals.stage = 'lookup'
      const api = connect(key, awb)
      const event = await api.open()
      if (!event || event.awb !== awb) return res.sendStatus(404)
      if (!Object.hasOwn(reasons, event.reason_code)) return res.sendStatus(422)
      const ref = createHash('sha256')
        .update(JSON.stringify([key, awb]))
        .digest('hex')
      res.locals.stage = 'open case'
      const item = open(ref, event)
      const id = randomUUID()
      res.locals.stage = 'session'
      sessions.set(id, { ref, awb, key, seen: item.proposal })
      if (!worker) setTimeout(() => sessions.delete(id), 1800000).unref()
      res.json({ conversation_id: id, ...reply(item) })
    })
    app.post(root + '/:id/messages', async (req, res) => {
      const session = sessions.get(req.params.id)
      if (!session) return res.sendStatus(404)
      const context = { ...session, api: connect(session.key, session.awb) }
      const response = await message(context, turn.parse(req.body).text)
      sessions.set(req.params.id, { ...session, seen: context.seen })
      res.json(response)
    })
  }
  app.use((err, req, res, next) => {
    const status =
      err instanceof z.ZodError
        ? 400
        : [400, 413, 409].includes(err.status)
          ? err.status
          : 502
    res.status(status).json({
      ...(status === 502 && res.locals.stage
        ? {
            stage: res.locals.stage,
            kind:
              err instanceof SyntaxError
                ? 'invalid response'
                : err instanceof TypeError
                  ? 'type'
                  : 'unavailable',
          }
        : {}),
      ...(Number.isInteger(err.upstream) ? { upstream: err.upstream } : {}),
      error:
        status === 400
          ? 'Invalid request'
          : status === 409
            ? 'Case busy or changed. Refresh and retry.'
            : 'Request unavailable',
    })
  })
  return app
}
