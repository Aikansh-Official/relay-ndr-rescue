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
  p.setDefaultTimeout(3500)
  p.on('pageerror', (e) => console.log(e.message))
  const url = 'http://127.0.0.1:' + server.address().port
  await p.goto(url)
  await p.locator('[name=password]').fill(process.env.DESK_PASSWORD)
  await p.getByText('Open workspace').click()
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
  console.log(
    'Passed desktop, tablet, mobile, login, takeover, preflight hold and reload',
  )
} finally {
  await b.close()
  server.close()
}
