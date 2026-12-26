import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { valid } from './intent.js'
import { transaction } from './store.js'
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
export function expired(check, now) {
  return now - check.created >= 86400000 || !valid(check.date, now)
}

export function dispatchChecks(app, root, { store, db, now }) {
  const { get, put, ids } = store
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
    transaction(db, () => {
      put('check-' + old.id, { ...old, replaced: check.id })
      put('check-' + check.id, check)
    })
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
}
