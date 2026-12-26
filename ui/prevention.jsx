import React, { useState, useEffect } from 'react'
import { api, Brand, Stats, names, stamp } from './shared.jsx'
import { Copy, Plus, ArrowUpRight } from 'lucide-react'
export function Checks({ checks, reload, update }) {
  const [review, reviewing] = useState(null)
  const [error, set] = useState('')
  const [copied, copy] = useState('')
  const days = Array.from(
    { length: 4 },
    (_, i) => new Date(Date.now() + 19800000 + i * 86400000),
  )
    .filter((d) => d.getUTCDay())
    .map((d) => d.toISOString().slice(0, 10))
  async function create(e) {
    e.preventDefault()
    const form = e.target
    const body = Object.fromEntries(new FormData(form))
    try {
      await api(
        review ? 'desk/checks/' + review.id + '/recheck' : 'desk/checks',
        { ...body, cod: !!body.cod },
      )
      set('')
      reviewing(null)
      form.reset()
      reload()
    } catch (e) {
      set(e.message)
    }
  }
  useEffect(() => {
    const t = setInterval(
      () =>
        api('desk/checks')
          .then(update)
          .catch((e) => set(e.message)),
      5000,
    )
    return () => clearInterval(t)
  }, [])
  return (
    <div className="split checks">
      <section>
        <h2>{review ? 'Recheck ' + review.order : 'New order'}</h2>
        {review && (
          <p>
            Resolve the flagged issues first. Creating a new check expires the
            old link and requires fresh customer confirmation.
          </p>
        )}
        <p>
          Use a synthetic reference. Share each link only with its intended
          recipient.
        </p>
        <form key={review?.id || 0} onSubmit={create}>
          <label>
            Order reference
            <input
              readOnly={!!review}
              defaultValue={review?.order || ''}
              name="order"
              placeholder="ORD-1048"
              pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{1,39}"
              required
            />
          </label>
          <label>
            Planned date · IST
            <select name="date">
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Delivery window
            <select name="slot">
              {['morning', 'afternoon', 'evening'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              defaultChecked={review?.cod ?? true}
              name="cod"
            />{' '}
            Cash on delivery
          </label>
          <button>
            <Plus />
            {review ? 'Create new check' : 'Create check'}
          </button>
          {review && (
            <button
              type="button"
              className="link"
              onClick={() => reviewing(null)}
            >
              Cancel
            </button>
          )}
          <p role="alert">{error}</p>
        </form>
      </section>
      <section>
        <div className="between">
          <h2>Dispatch list</h2>
          <a className="link" href="/api/desk/manifest.csv" download>
            Export ready CSV
          </a>
        </div>
        <p>
          Only customer-confirmed orders qualify for the ready list. Holds
          require manual follow-up.
        </p>
        {checks.length === 0 && (
          <p>No checks yet. Create an order to open the customer view.</p>
        )}
        {checks.map((c) => {
          const url = location.origin + '/#check/' + c.id
          const expired = c.expired
          return (
            <div className="check" key={c.id}>
              <div className="between">
                <b>{c.order}</b>
                <em
                  className={c.state === 'Ready' && !expired ? 'done' : 'human'}
                >
                  {expired ? 'Expired' : c.state}
                </em>
              </div>
              <p>
                {c.date} · {c.slot} · {c.cod ? 'COD' : 'Prepaid'}
              </p>
              {c.flags?.map((f) => (
                <b key={f}>{f} · </b>
              ))}
              {(expired || c.state === 'Hold for review') && (
                <p>
                  <button
                    className="link"
                    onClick={() => {
                      reviewing(c)
                      window.scrollTo(0, 0)
                    }}
                  >
                    Review and recheck
                  </button>
                </p>
              )}
              {!expired && !c.answers && (
                <div className="filters">
                  <a href={url} target="_blank" rel="noreferrer">
                    Customer view <ArrowUpRight />
                  </a>
                  <button
                    className="link"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url)
                        copy(c.id)
                      } catch {
                        set('Copy the customer view link manually.')
                      }
                    }}
                  >
                    <Copy />
                    {copied === c.id ? 'Copied' : 'Copy link'}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </section>
    </div>
  )
}
export function Customer({ id }) {
  const [data, set] = useState(),
    [msg, error] = useState('')
  const path = 'check/' + encodeURIComponent(id)
  useEffect(() => {
    api(path)
      .then(set)
      .catch((e) => error(e.message))
  }, [])
  async function submit(e) {
    e.preventDefault()
    const fields = new FormData(e.target)
    try {
      set(
        await api(path, {
          available: fields.get('available') === 'yes',
          address: fields.get('address') === 'yes',
          payment: !data.cod || fields.get('payment') === 'yes',
        }),
      )
    } catch (e) {
      error(e.message)
    }
  }
  return (
    <div className="entry">
      <form onSubmit={submit}>
        <Brand />
        <h1>Before we deliver</h1>
        {data && (
          <>
            <p>
              {data.date} · {data.slot} IST ·{' '}
              {data.cod ? 'Cash on delivery' : 'Prepaid'}
            </p>
            {data.flags ? (
              <h2>
                {data.flags.length
                  ? 'Your order was flagged for review.'
                  : 'Your availability is confirmed.'}
              </h2>
            ) : (
              <>
                {Object.entries({
                  available: 'Can you receive it then?',
                  address: 'Is your order address correct?',
                  ...(data.cod ? { payment: 'Will you have cash ready?' } : {}),
                }).map(([key, q]) => (
                  <fieldset key={key}>
                    <legend>{q}</legend>
                    {['Yes', 'No'].map((v) => (
                      <label key={v}>
                        <input
                          required
                          type="radio"
                          name={key}
                          value={v.toLowerCase()}
                        />
                        {v}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button>Confirm answers</button>
              </>
            )}
          </>
        )}
        <p role="alert">{msg}</p>
      </form>
    </div>
  )
}
export function Analytics({ data }) {
  const [brand, select] = useState(''),
    [date, from] = useState('')
  const rows = data.rows.filter(
    (x) =>
      (!brand || x.brand === brand) &&
      (!date ||
        new Date(new Date(x.time).getTime() + 19800000)
          .toISOString()
          .slice(0, 10) >= date),
  )
  const completed = rows.filter((x) => x.finished)
  const times = completed
    .map((x) => x.finished - x.started)
    .sort((a, b) => a - b)
  const rescued = completed.filter((x) => x.action !== 'rto').length
  const contacts = rows.filter((x) => x.started).length
  const groups = Object.keys(names).map((k) => [
    k,
    rows.filter((x) => x.reason === k),
  ])
  const actions = [
    'Confirm availability before dispatch',
    'Require address and PIN review',
    'Offer a preferred window',
    'Confirm order intent',
    'Check cash readiness',
  ]
  return (
    <>
      <div className="filters">
        <select aria-label="Brand" onChange={(e) => select(e.target.value)}>
          <option value="">All brands</option>
          {[...new Set(data.rows.map((x) => x.brand))].sort().map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          Failed from{' '}
          <input type="date" onChange={(e) => from(e.target.value)} />
        </label>
      </div>
      <Stats rows={rows} />
      <section>
        <h2>Intervention outcomes</h2>
        <p>
          {rescued} positive actions across {contacts} contacted cases ·{' '}
          {contacts
            ? ((100 * rescued) / contacts).toFixed(1) + '%'
            : 'Rate unavailable'}{' '}
          · Returns excluded from positive actions
        </p>
        <p>
          Median contact to resolution ·{' '}
          {times.length
            ? Math.round(
                (times[Math.floor(times.length / 2)] +
                  times[Math.floor((times.length - 1) / 2)]) /
                  2000,
              ) + ' sec'
            : 'No resolutions'}
        </p>
        <p>
          Delivery outcomes and cost per rescue unavailable. No delivery or
          billing feed.
        </p>
        <p>
          All sessions · {data.usage?.calls || 0} model requests reserved ·{' '}
          {data.usage?.tokens || 0} reported tokens
        </p>
      </section>
      <section>
        <h2>Where to intervene earlier</h2>
        <p>
          Failure counts show workload. Shipment totals are needed to compare
          risk.
        </p>
        {groups.map(([k, g], i) => (
          <div className="check" key={k}>
            <div className="between">
              <b>{names[k]}</b>
              <span>
                {g.length} reports · {g.filter((r) => r.attempt === 2).length}{' '}
                second attempts
              </span>
            </div>
            <p>{actions[i]}</p>
          </div>
        ))}
      </section>
    </>
  )
}
