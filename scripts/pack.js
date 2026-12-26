import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Only the desk's display fields go into the server bundle.
const lines = readFileSync('.private/pack/ndr_events.jsonl', 'utf8')
  .trim()
  .split('\n')
const pins = new Set()
const rows = lines.map((line) => {
  const e = JSON.parse(line)
  pins.add(String(e.address.pincode))
  return {
    id: createHash('sha256')
      .update('Pilot replay' + e.awb)
      .digest('hex')
      .slice(0, 16),
    brand: e.brand,
    awb: e.awb.slice(-5),
    city: e.address.city,
    reason: e.reason_code,
    attempt: e.attempt_no,
    time: e.attempted_at,
    lang: e.customer.preferred_language || 'en',
  }
})
writeFileSync('worker/pilot.json', JSON.stringify({ rows, pins: [...pins] }))
