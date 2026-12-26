import React from 'react'
import {
  Layers3,
  PackageOpen,
  Truck,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react'
const names = {
  CUSTOMER_NOT_REACHABLE: 'Unreachable',
  ADDRESS_ISSUE: 'Address issue',
  FUTURE_DELIVERY_REQUESTED: 'Later delivery',
  CUSTOMER_REFUSED: 'Refused',
  COD_NOT_READY: 'Cash unavailable',
}
const num = (n) => n.toLocaleString('en-IN')
const stamp = (t) =>
  new Date(t).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
async function api(path = '', body) {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401) throw Error('Sign in with your desk password.')
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.error ||
        'Unavailable or expired. Refresh and try again.',
    )
  return res.json()
}
function Brand() {
  return (
    <strong className="brand">
      <span>
        <Layers3 size={23} />
      </span>
      Relay
    </strong>
  )
}
function Stats({ rows }) {
  const counts = [
    ['Failed deliveries', rows.length, PackageOpen],
    ['Second attempts', rows.filter((x) => x.attempt === 2).length, Truck],
    ['Contacted', rows.filter((x) => x.started).length, MessagesSquare],
    ['Resolved', rows.filter((x) => x.state === 'done').length, ShieldCheck],
  ]
  return (
    <section className="stats">
      {counts.map(([name, n, Icon]) => (
        <div key={name}>
          <span>
            <Icon />
            {name}
          </span>
          <strong>{num(n)}</strong>
        </div>
      ))}
    </section>
  )
}

export { api, Brand, names, Stats, num, stamp }
