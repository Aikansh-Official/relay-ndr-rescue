import { readFileSync } from 'node:fs'
import { initial, handle, tick } from '../server/flow.js'
import { istDay } from '../server/intent.js'
const read = (name) =>
  readFileSync('.private/pack/' + name + '.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
const pins = new Set(read('ndr_events').map((e) => String(e.address.pincode)))
const now = Date.parse('2026-12-21T05:00:00Z')
const results = {}
function add(key, correct) {
  const r = (results[key] ??= { count: 0, passed: 0 })
  r.count++
  if (correct) r.passed++
}
for (const { customer_turns, language, city, reason_code, gold } of read(
  'sample_conversations',
)) {
  const item = initial(
    {
      reason_code,
      address: { city },
      customer: { preferred_language: language },
    },
    now,
  )
  const writes = []
  const session = {
    api: {
      pin: async (code) => pins.has(code),
      verified: async () => true,
      book: async (plan) => writes.push(['reattempt', plan]),
      write: async (action, plan) => writes.push([action, plan]),
    },
  }
  for (const raw of customer_turns)
    await handle({
      item,
      session,
      raw,
      now,
      save: () => {},
      current: () => item,
    })
  if (!customer_turns.length) {
    tick(item, now + 1800000)
    tick(item, now + 5400000)
  }
  let result =
    { stopped: 'opt_out', closed: 'close_politely', human: 'no_reply' }[
      item.state
    ] || item.outcome
  if (item.state === 'done')
    result = item.action === 'address' ? 'address_update' : item.action
  let correct = gold.action === result && writes.length <= 1
  if (gold.action === 'reattempt')
    correct =
      correct &&
      item.plan.slot === gold.slot &&
      item.plan.date === istDay(now, gold.day_offset)
  if (gold.action === 'address_update')
    correct =
      correct &&
      ['line1', 'landmark', 'pincode'].every(
        (k) => item.plan[k] === String(gold[k]),
      )
  if (gold.must_reject_pincode) correct = correct && !!item.rejected
  for (const key of ['All', language, reason_code, gold.action])
    add(key, correct)
}
console.table(results)
