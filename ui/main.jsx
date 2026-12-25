import React, { useState as state, useEffect as effect } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import {
  LayoutDashboard,
  ListFilter,
  ShieldCheck,
  ChartNoAxesCombined,
  LogOut,
  Menu,
  ChevronRight,
  ArrowUpRight,
  Search,
  ArrowRight,
  ArrowLeft,
  PackageOpen,
  Send,
  Headphones,
  Check,
  Copy,
  Plus,
  Layers3,
  Clock3,
  Truck,
  MessagesSquare,
} from 'lucide-react'
import './style.css'
const names = {
  CUSTOMER_NOT_REACHABLE: 'Unreachable',
  ADDRESS_ISSUE: 'Address issue',
  FUTURE_DELIVERY_REQUESTED: 'Later delivery',
  CUSTOMER_REFUSED: 'Refused',
  COD_NOT_READY: 'Cash unavailable',
}
const colors = ['#16765d', '#eda74b', '#7495bd', '#d77868', '#9b87bb']
const statuses = {
  new: 'Uncontacted',
  asking: 'Awaiting reply',
  confirm: 'Confirming',
  human: 'Needs operator',
  stopped: 'Opted out',
  done: 'Resolved',
  pending: 'Verifying',
  closed: 'Closed',
}
const pages = ['Overview', 'NDR queue', 'Pre-dispatch', 'Analytics']
const icons = [LayoutDashboard, ListFilter, ShieldCheck, ChartNoAxesCombined]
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
function Login({ reload, error }) {
  const [msg, set] = state('')
  return (
    <div className="entry">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api('login', { password: e.target.password.value })
            reload()
          } catch (e) {
            set(e.message)
          }
        }}
      >
        <Brand />
        <h1>Delivery operations</h1>
        <p>Dellivery · Local pilot</p>
        <label>
          Desk password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button>
          Open workspace <ArrowRight />
        </button>
        <p role="alert">{msg || error}</p>
      </form>
    </div>
  )
}
function Breakdown({ rows, choose }) {
  const bins = Object.keys(names).map((k, i) => ({
    k,
    i,
    n: rows.filter((r) => r.reason === k).length,
  }))
  return (
    <section>
      <div className="between">
        <h2>Why deliveries failed</h2>
        <span>By report volume</span>
      </div>
      <div className="bar">
        {bins.map((b) => (
          <i key={b.k} style={{ flex: b.n, background: colors[b.i] }} />
        ))}
      </div>
      <div className="bins">
        {bins.map(({ k, i, n }) => (
          <button key={k} onClick={() => choose(k)}>
            <span>
              <i style={{ background: colors[i] }} />
              {names[k]}
            </span>
            <strong>
              {num(n)}{' '}
              <small>{((100 * n) / (rows.length || 1)).toFixed(1)}%</small>
            </strong>
          </button>
        ))}
      </div>
    </section>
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
function Queue({ rows, reason, setReason, open, short, more }) {
  const [q, query] = state(''),
    [status, filter] = state(''),
    [limit, setLimit] = state(25)
  const filtered = rows.filter(
    (x) =>
      (!reason || x.reason === reason) &&
      (!status || x.state === status) &&
      [x.brand, x.city, x.awb]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  return (
    <section className="queue">
      <div className="between">
        <h2>
          {short ? 'Priority queue' : 'Shipments'}{' '}
          <small>{short ? '' : num(filtered.length)}</small>
        </h2>
        {short ? (
          <button className="link" onClick={more}>
            View queue <ArrowUpRight />
          </button>
        ) : (
          <span>Second failures first within each priority</span>
        )}
      </div>
      {!short && (
        <div className="filters">
          <label className="search">
            <Search />
            <input
              aria-label="Search"
              placeholder="Brand, city or AWB suffix"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <select
            aria-label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            <option value="">All reasons</option>
            {Object.entries(names).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="State"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All states</option>
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="row header">
        <span>Shipment / Brand</span>
        <span>Destination</span>
        <span>Failure reason</span>
        <span>Attempt</span>
        <span>Status</span>
        <span />
      </div>
      {filtered.slice(0, short ? 6 : limit).map((x) => (
        <button className="row" key={x.id} onClick={() => open(x)}>
          <span>
            <b>{x.brand}</b>
            <small>••• {x.awb}</small>
          </span>
          <span>{x.city}</span>
          <span>
            <i
              style={{
                background: colors[Object.keys(names).indexOf(x.reason)],
              }}
            />
            {names[x.reason]}
          </span>
          <span>{x.attempt === 2 ? '2nd' : '1st'}</span>
          <span>
            <em className={x.state}>{statuses[x.state]}</em>
          </span>
          <ChevronRight />
        </button>
      ))}
      {!filtered.length && <p>No matching shipments.</p>}
      {!short && limit < filtered.length && (
        <button className="link" onClick={() => setLimit(limit + 25)}>
          Load more
        </button>
      )}
    </section>
  )
}
function Case({ row, back, reload, mode }) {
  const [item, set] = state(null),
    [err, error] = state(''),
    [working, busy] = state(false),
    [text, edit] = state(''),
    [role, switchTo] = state('customer')
  const path = 'desk/' + row.id
  effect(() => {
    let active = true
    const refresh = () =>
      api(path)
        .then((x) => {
          if (active) set(x)
        })
        .catch((e) => error(e.message))
    refresh()
    const id = setInterval(refresh, 10000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [path])
  async function run(op) {
    busy(true)
    error('')
    try {
      set(
        await api(path, {
          op,
          seen: item?.proposal || null,
          ...(['operator', 'customer'].includes(op) ? { text } : {}),
        }),
      )
      edit('')
      reload()
    } catch (e) {
      error(e.message)
    } finally {
      busy(false)
    }
  }
  const human = item?.state === 'human'
  const terminal = ['done', 'closed', 'stopped'].includes(item?.state)
  return (
    <>
      <button className="link" onClick={back}>
        <ArrowLeft /> Queue
      </button>
      <h1>
        {row.brand} · ••• {row.awb}
      </h1>
      <div className="split">
        <section>
          <div className="between">
            <h2>Customer chat</h2>
            <em>{mode}</em>
          </div>
          <div className="chat">
            {!item ? (
              <p>
                Open a conversation to record the first contact in the web chat.
              </p>
            ) : (
              item.history
                .filter((x) => x.who !== 'system')
                .map((x, i) => (
                  <div key={i} className={x.who}>
                    <small>
                      {x.who} · {stamp(x.at)}
                    </small>
                    {x.text}
                  </div>
                ))
            )}
          </div>
          {!item ? (
            <button disabled={working} onClick={() => run('start')}>
              Start conversation <Send />
            </button>
          ) : terminal ? (
            <p>Conversation ended · {statuses[item.state]}</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run(human ? role : 'customer')
              }}
            >
              {human && (
                <select
                  aria-label="Send as"
                  value={role}
                  onChange={(e) => switchTo(e.target.value)}
                >
                  <option value="customer">Customer simulator</option>
                  <option value="operator">Desk operator</option>
                </select>
              )}
              <div className="filters">
                <input
                  required
                  maxLength={600}
                  aria-label="Message"
                  value={text}
                  onChange={(e) => edit(e.target.value)}
                  placeholder={
                    human && role === 'operator'
                      ? 'Reply as operator'
                      : 'Reply as customer…'
                  }
                />
                <button disabled={working || !text.trim()} aria-label="Send">
                  <Send />
                </button>
              </div>
            </form>
          )}
          <p role="alert">{err}</p>
        </section>
        <section>
          <h2>Shipment details</h2>
          <p>
            {row.city} · {row.lang.toUpperCase()} · Attempt {row.attempt}
          </p>
          <b>{names[row.reason]}</b>
          <p>{stamp(row.time)} IST</p>
          {item && (
            <>
              <em className={item.state}>{statuses[item.state]}</em>
              <p>Action · {item.action}</p>
              {item.providerError && <p>AI unavailable · local rules active</p>}
              {!terminal && item.state !== 'pending' && (
                <button
                  disabled={working}
                  onClick={() => run(human ? 'resume' : 'claim')}
                >
                  <Headphones />
                  {human ? 'Resume automation' : 'Take over'}
                </button>
              )}
              <h3>Activity</h3>
              {item.history.map((x, i) => (
                <p key={i}>
                  <small>{stamp(x.at)}</small>
                  {x.who === 'system' ? x.text : x.who + ' message'}
                </p>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  )
}
function App() {
  const [data, set] = state(null),
    [page, go] = state(0),
    [selected, pick] = state(null),
    [reason, filter] = state(''),
    [error, fail] = state(''),
    [menu, toggle] = state(false)
  function reload() {
    api('desk')
      .then((d) => {
        set(d)
        fail('')
      })
      .catch((e) => {
        set(null)
        fail(e.message)
      })
  }
  effect(() => {
    reload()
    const t = setInterval(reload, 30000)
    return () => clearInterval(t)
  }, [])
  if (!data)
    return (
      <Login reload={reload} error={error.startsWith('Sign in') ? '' : error} />
    )
  const { rows, checks, mode } = data
  const rank = { human: 0, pending: 1, confirm: 2, new: 3, asking: 4 }
  rows.sort(
    (a, b) =>
      (rank[a.state] ?? 5) - (rank[b.state] ?? 5) ||
      b.attempt - a.attempt ||
      a.time.localeCompare(b.time),
  )
  function nav(p, r = '') {
    go(p)
    pick(null)
    filter(r)
    toggle(false)
    window.scrollTo(0, 0)
  }
  const queue = (
    <Queue
      rows={rows}
      short={!page}
      reason={reason}
      setReason={filter}
      open={(r) => {
        nav(1)
        pick(r)
      }}
      more={() => nav(1)}
    />
  )
  return (
    <>
      <aside className={menu ? 'show' : ''}>
        <Brand />
        <small>DELLIVERY &nbsp; / &nbsp; OPS</small>
        {pages.map((name, i) => {
          const Icon = icons[i]
          return (
            <button
              className={page === i ? 'active' : ''}
              onClick={() => nav(i)}
              key={i}
            >
              <Icon />
              {name}
            </button>
          )
        })}
        <footer>
          <small>{data.ai ? 'Gemini configured' : 'Local classifier'}</small>
          <button
            onClick={async () => {
              await api('desk/logout', {})
              location.reload()
            }}
          >
            <LogOut />
            Sign out
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Toggle navigation"
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <b>Operations</b>
          <ChevronRight />
          {pages[page]}
          <em>{mode}</em>
        </header>
        <article onClick={() => toggle(false)}>
          {selected ? (
            <Case
              row={selected}
              mode={mode}
              reload={reload}
              back={() => nav(1, reason)}
            />
          ) : (
            <>
              <div className="between heading">
                <div>
                  <h1>
                    {
                      [
                        'Delivery overview',
                        'NDR queue',
                        'Pre-dispatch checks',
                        'Recovery analytics',
                      ][page]
                    }
                  </h1>
                  <p>
                    {
                      [
                        mode === 'Pilot replay'
                          ? 'Pilot pack v1.1 · Synthetic reports · Local actions only'
                          : data.sync,
                        'Open a shipment to view the conversation and activity.',
                        'Check availability, address and payment before loading a parcel.',
                        'Recorded web chats and verified actions · ' + mode,
                      ][page]
                    }
                  </p>
                </div>
                {page === 0 && (
                  <button onClick={() => nav(2)}>
                    <Plus />
                    New check
                  </button>
                )}
              </div>
              {page === 0 && (
                <>
                  <Stats rows={rows} />
                  <button className="dispatch" onClick={() => nav(2)}>
                    <ShieldCheck />
                    <b>Before dispatch</b>
                    <span>
                      {checks.length
                        ? checks.filter(
                            (c) => !c.expired && c.state === 'Hold for review',
                          ).length +
                          ' flagged for review · ' +
                          checks.filter((c) => !c.expired && !c.answers)
                            .length +
                          ' unanswered'
                        : 'Check the delivery window, address and cash before loading.'}
                    </span>
                    <ArrowRight />
                  </button>
                  <Breakdown rows={rows} choose={(r) => nav(1, r)} />
                  {queue}
                </>
              )}
              {page === 1 && queue}
              {page === 2 && (
                <Checks
                  checks={checks}
                  reload={reload}
                  update={(checks) => set((d) => (d ? { ...d, checks } : d))}
                />
              )}
              {page === 3 && <Analytics data={data} />}
            </>
          )}
        </article>
      </main>
    </>
  )
}
import { Checks, Customer, Analytics } from './prevention.jsx'
export { api, Brand, Stats, Breakdown, names, stamp }
createRoot(document.getElementById('root')).render(
  location.hash.startsWith('#check/') ? (
    <Customer id={location.hash.slice(7)} />
  ) : (
    <App />
  ),
)
