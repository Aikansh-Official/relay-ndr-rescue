import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.private', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(14000)
  const url = 'https://relay-ndr-rescue.aikanshkatiyar.workers.dev'
  await page.goto(url)
  assert.equal(page.url(), url + '/')
  await page.locator('[name=password]').fill(process.env.DESK_PASSWORD)
  await page.getByText('Open workspace').click()
  await page.getByText('Priority queue').waitFor()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await page.screenshot({ path: '.private/hosted-' + width + '.png' })
  }
  await page.getByText('New check').click()
  await page.getByText('Dispatch list').waitFor()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByText('NDR queue', { exact: true }).first().click()
  await page.getByPlaceholder('Brand, city or AWB suffix').fill('Chennai')
  await page.locator('button.row').first().click()
  await page.getByText('Shipment details').waitFor()
  await page.getByText('Sign out').click()
  await page.getByText('Open workspace').waitFor()
  console.log('Hosted Chrome checks passed')
} finally {
  await browser.close()
}
