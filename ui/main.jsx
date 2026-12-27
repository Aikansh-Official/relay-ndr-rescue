import React, { useState, useEffect } from 'react'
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
function Login({ reload, error }) {
  const [msg, set] = useState('')
  const [busy, pending] = useState('')
  async function login(password, action) {
    pending(action)
    set('')
    try {
      await api('login', { password })
      await reload()
    } catch (err) {
      set(err.message)
    } finally {
      pending('')
    }
  }
  return (
    <div className="entry">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!busy) login(e.currentTarget.password.value, 'desk')
        }}
      >
        <Brand />
        <h1>Delivery operations</h1>
        <p>
          Explore 2,000 synthetic deliveries in your own session. No calls or
          live bookings.
        </p>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => login('relay-demo', 'demo')}
        >
          {busy === 'demo' ? 'Opening demo…' : 'Try Demo'} <ArrowRight />
        </button>
        <div className="operator-divider">Operator sign-in</div>
        <label>
          Desk password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button className="operator-login" disabled={!!busy}>
          {busy === 'desk' ? 'Signing in…' : 'Open workspace'} <ArrowRight />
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
function Queue({ rows, reason, setReason, open, short, more }) {
  const [q, query] = useState(''),
    [status, filter] = useState(''),
    [limit, setLimit] = useState(25)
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
function Case({ row, back, reload, mode, voiceEnabled }) {
  const [item, set] = useState(null),
    [err, error] = useState(''),
    [working, busy] = useState(false),
    [text, edit] = useState(''),
    [role, switchTo] = useState('customer')
  const path = 'desk/' + row.id
  useEffect(() => {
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
              {item.voice && <p>Trial call · {item.voice}</p>}
              {item.voice === 'scheduled' ? (
                <button disabled={working} onClick={() => run('cancelVoice')}>
                  Cancel trial call
                </button>
              ) : (
                item.state === 'asking' &&
                item.due &&
                !item.reminded &&
                !item.voice &&
                (voiceEnabled ? (
                  <p>
                    <button
                      disabled={working}
                      onClick={() => {
                        if (
                          confirm(
                            'Schedule one real Twilio trial call to the configured test phone if this chat stays unanswered?',
                          )
                        )
                          run('voice')
                      }}
                    >
                      Schedule trial call
                    </button>
                  </p>
                ) : (
                  <p>
                    Trial calling unavailable · one chat reminder will be sent.
                  </p>
                ))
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
  const [data, set] = useState(null),
    [page, go] = useState(0),
    [selected, pick] = useState(null),
    [reason, filter] = useState(''),
    [error, fail] = useState(''),
    [menu, toggle] = useState(false)
  function reload() {
    return api('desk')
      .then((d) => {
        set(d)
        fail('')
      })
      .catch((e) => {
        set(null)
        fail(e.message)
      })
  }
  useEffect(() => {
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
          <em>{data.demo ? 'Demo replay' : mode}</em>
        </header>
        <article onClick={() => toggle(false)}>
          {selected ? (
            <Case
              row={selected}
              mode={data.demo ? 'Demo replay' : mode}
              voiceEnabled={data.voiceEnabled}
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
                          ? 'Pilot pack v1.1 · Synthetic reports · Simulated actions'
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
import { api, Brand, names, Stats, num, stamp } from './shared.jsx'
createRoot(document.getElementById('root')).render(
  location.hash.startsWith('#check/') ? (
    <Customer id={location.hash.slice(7)} />
  ) : (
    <App />
  ),
)
