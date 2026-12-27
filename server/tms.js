import { setTimeout as wait } from 'node:timers/promises'
import { createHash } from 'node:crypto'
const base = 'https://d2fx6o52qv8n2b.cloudfront.net/v1/'
const budgets = new Map()
function clearExpiredBudgets() {
  for (const [id, b] of budgets)
    if (b.until <= Date.now() && b.times.at(-1) < Date.now() - 60000)
      budgets.delete(id)
}
export function sandbox(key, awb) {
  clearExpiredBudgets()
  const hash = createHash('sha256').update(key).digest('hex')
  async function request(path, body, id) {
    const headers = {
      Authorization: 'Bearer ' + key,
      Accept: 'application/json',
      'User-Agent': 'RelayPilot/1.0',
    }
    if (body)
      Object.assign(headers, {
        'Content-Type': 'application/json',
        'Idempotency-Key': id,
      })
    for (let i = 0; i < 3; i++) {
      const now = Date.now()
      const budget = budgets.get(hash) || { times: [], until: 0 }
      budget.times = budget.times.filter((t) => t > now - 60000)
      if (budget.times.length >= 30 || budget.until > now)
        throw Object.assign(Error('Quota paused'), { upstream: 429 })
      budget.times.push(now)
      budgets.set(hash, budget)
      const r = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers,
        body: JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
      }).catch(() => null)
      if (r?.ok) return r.json()
      let delay = 300 * 2 ** i + Math.random() * 200
      if (r?.status === 429) {
        delay = Math.max(
          1000,
          (Number(r.headers.get('retry-after')) || 60) * 1000,
        )
        budget.until = Date.now() + delay
        if (delay > 3000) throw Error('Quota paused')
      } else if (r && r.status < 500)
        throw Object.assign(Error('Sandbox rejected request'), {
          upstream: r.status,
        })
      if (i === 2)
        throw Object.assign(Error('Sandbox unavailable'), {
          upstream: r?.status ?? 0,
        })
      await wait(delay)
    }
  }
  const path = 'shipments/' + awb
  const rows = (d) =>
    Array.isArray(d) ? d : (d.items ?? d.events ?? d.data ?? d.ndrs)
  return {
    async page(page) {
      const data = await request('ndr?status=open&per_page=50&page=' + page)
      return { rows: rows(data), next: data.next_page }
    },
    async open() {
      const data = await request('ndr?status=open&awb=' + awb)
      return rows(data)?.find(
        (x) => x.awb === awb && (!x.status || x.status === 'open'),
      )
    },
    async pin(code) {
      return (await request('pincodes/' + code)).serviceable === true
    },
    book: (plan, id) =>
      request(path + '/reattempt', { ...plan, note: 'Customer confirmed' }, id),
    write: (action, plan, id) =>
      request(
        path +
          '/' +
          {
            address: 'address',
            prepaid: 'payment-mode',
            rto: 'rto',
            stop: 'opt-out',
          }[action],
        plan,
        id,
      ),
    async verified(plan, action = 'reattempt') {
      const s = await request(path)
      if (s.awb !== awb || !Array.isArray(s.timeline)) return false
      if (action === 'reattempt' && s.timeline.some((e) => e.event)) {
        const events = s.timeline.filter(
          (e) => e.event === 'REATTEMPT_SCHEDULED',
        )
        return (
          s.status === 'REATTEMPT_SCHEDULED' &&
          s.next_attempt?.date === plan.date &&
          s.next_attempt?.slot === plan.slot &&
          events.length === 1 &&
          events[0].detail?.startsWith(plan.date + ' ' + plan.slot + ':') ===
            true
        )
      }
      const types = {
        reattempt: ['reattempt', 'reattempt_scheduled'],
        address: ['address', 'address_updated'],
        prepaid: ['payment_mode_updated', 'prepaid'],
        stop: ['opt_out', 'opted_out'],
        rto: ['rto', 'rto_confirmed'],
      }
      const events = s.timeline.filter((e) => types[action].includes(e.type))
      const payload = events[0]?.payload ?? events[0]
      return (
        events.length === 1 &&
        Object.entries(plan).every(([k, v]) => payload[k] === v)
      )
    },
  }
}
