import { chromium } from 'playwright'
import { createApp } from '../server/app.js'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.private', { recursive: true })
process.env.DESK_PASSWORD = randomUUID()
delete process.env.TMS_API_KEY
const app = createApp({
  db: new DatabaseSync(':memory:'),
  consoleEnabled: true,
})
const server = app.listen(0, '127.0.0.1')
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage()
  p.setDefaultTimeout(14000)
  p.on('pageerror', (e) => console.log(e.message))
  const url = process.argv[2] || 'http://127.0.0.1:' + server.address().port
  await p.goto(url)
  await check(390, 'demo-mobile')
  await check(1440, 'demo-desktop')
  await p.getByText('Try Demo').click()
  await p.getByText('Demo replay').first().waitFor()
  const other = await b.newPage()
  await other.goto(url)
  await other.locator('[name=password]').fill('relay-demo')
  await other.getByText('Open workspace').click()
  await other.getByText('Priority queue').waitFor()
  await p.getByText('Priority queue').waitFor()
  async function check(width, name) {
    await p.setViewportSize({ width, height: 900 })
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await p.screenshot({ path: '.private/' + name + '.png' })
  }
  for (const w of [390, 1024, 1440]) await check(w, 'screen' + w)
  await p.locator('button.row').first().click()
  await p.getByText('Start conversation').click()
  await p.getByText('Take over').click()
  await p.getByText('Resume automation').waitFor()
  await p.locator('[aria-label="Message"]').fill('today morning')
  await p.locator('[aria-label="Send"]').click()
  await p.getByText('today morning').waitFor()
  await p.getByText('Resume automation').click()
  await p.getByText('Automation resumed').waitFor()
  await p.getByText('Pre-dispatch', { exact: true }).click()
  await p.locator('[name=order]').fill('TEST-123')
  await p.getByText('Create check').click()
  const a = p.getByRole('link', { name: 'Customer view' })
  await a.waitFor()
  const customer = await b.newPage({ viewport: { width: 390, height: 844 } })
  const link = await a.getAttribute('href')
  await customer.goto(link)
  for (const key of ['available', 'address', 'payment'])
    await customer
      .locator(
        '[name=' + key + '][value=' + (key === 'address' ? 'no' : 'yes') + ']',
      )
      .check()
  await customer.getByText('Confirm answers').click()
  await customer.getByText('Your order was flagged', { exact: false }).waitFor()
  await customer.reload()
  await customer.getByText('Your order was flagged', { exact: false }).waitFor()
  await p.getByText('Hold for review').waitFor({ timeout: 7000 })
  await check(390, 'held')
  await check(1440, 'held-desktop')
  const read = async (page, path) =>
    (await page.request.get(url + '/api/desk' + path)).json()
  const data = await read(other, '')
  assert.equal(data.demo, true)
  assert.equal(data.voiceEnabled, false)
  assert.equal(data.ai, false)
  assert.equal(data.checks.length, 0)
  assert.ok(data.rows.every((row) => row.state === 'new'))
  assert.equal((await read(p, '/checks'))[0].state, 'Hold for review')
  const manifest = async () =>
    (await p.request.get(url + '/api/desk/manifest.csv')).text()
  assert.doesNotMatch(await manifest(), /TEST-123/)
  await p.locator('[name=order]').fill('TEST-456')
  await p.getByText('Create check').click()
  const ready = p.getByRole('link', { name: 'Customer view' }).first()
  await p.getByText('TEST-456', { exact: false }).first().waitFor()
  await customer.goto(await ready.getAttribute('href'))
  await customer.reload()
  for (const key of ['available', 'address', 'payment'])
    await customer.locator('[name=' + key + '][value=yes]').check()
  await customer.getByText('Confirm answers').click()
  await customer.waitForFunction(
    () => !document.querySelector('input[name=available]'),
  )
  assert.match(await manifest(), /TEST-456/)
  await p.getByText('Analytics', { exact: true }).first().click()
  await p.getByText('Sign out').click()
  await p.getByText('Try Demo').waitFor()
  assert.equal((await p.request.get(url + '/api/desk')).status(), 401)
  assert.equal(
    (
      await customer.request.get(url + '/api/check/' + link.split('/').pop())
    ).status(),
    404,
  )
  console.log('Demo button, password, isolation, ready CSV and logout passed')
  console.log(
    'Passed desktop, tablet, mobile, login, takeover, preflight hold and reload',
  )
} finally {
  await b.close()
  server.close()
}
