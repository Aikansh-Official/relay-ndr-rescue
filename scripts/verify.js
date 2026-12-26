import assert from 'node:assert/strict'
const url = process.argv[2] || 'http://127.0.0.1:8792'
const base = new URL(url)
if (
  !['127.0.0.1', 'localhost'].includes(base.hostname) &&
  !(
    base.protocol === 'https:' &&
    /^relay-ndr-rescue\.[\w-]+\.workers\.dev$/.test(base.hostname)
  )
)
  throw Error('Check pilot URL')
let cookie = ''
async function call(path, body, code = 200) {
  const r = await fetch(base.origin + path, {
    redirect: 'error',
    method: body ? 'POST' : 'GET',
    headers: {
      cookie,
      'Content-Type': 'application/json',
      origin: base.origin,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  console.log(path.split('/').slice(0, 3).join('/'), r.status)
  assert.equal(r.status, code)
  if (path === '/api/login' && r.ok) {
    const line = r.headers.get('set-cookie')
    if (base.protocol === 'https:') assert.match(line, /;\s*Secure/i)
    cookie = line.split(';')[0]
  }
  return r.headers.get('content-type')?.includes('application/json')
    ? r.json()
    : r.text()
}
assert.equal((await call('/health')).ok, true)
await call('/api/desk', null, 401)
await call('/api/login', { password: process.env.DESK_PASSWORD })
const data = await call('/api/desk')
assert.equal(data.rows.length, 2000)
assert.equal(data.mode, 'Pilot replay')
console.log('Rows:', data.rows.length)
await call(
  '/api/eval/conversations',
  { awb: '../', tms_api_key: 'invalid' },
  400,
)
await call('/api/eval/conversations/unknown/messages', { text: 'yes' }, 404)
if (process.argv.includes('--journey')) {
  for (const [lang, script] of [
    ['hi', /[ऀ-ॿ]/],
    ['ta', /[஀-௿]/],
  ]) {
    const row = data.rows.find(
      (r) =>
        r.lang === lang && r.reason === 'ADDRESS_ISSUE' && r.state === 'new',
    )
    const path = '/api/desk/' + row.id
    const item = await call(path, { op: 'start' })
    assert.match(item.history[0].text, script)
    assert.equal(
      (
        await call(path, {
          op: 'customer',
          text: '42 Test Lane, Test Park, Delhi, 00000',
        })
      ).state,
      'asking',
    )
  }
}
await call('/api/desk/logout', {})
await call('/api/desk', null, 401)
