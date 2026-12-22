// A goal card keeps adding and withdrawing behind one button. When the transfers linked to goals
// don't load, progress isn't shown as complete and can't be changed.
import { test, expect, isPhone } from './test'

const card = (page: import('@playwright/test').Page, name: string) =>
  page.locator('[data-slot=card]', { has: page.getByRole('heading', { level: 2, name, exact: true }) })

test('add savings to reach a goal', async ({ page, db }) => {
  await page.goto('/goals')
  const laptop = card(page, 'New laptop') // RM 4,200 of RM 4,500
  await expect(laptop.getByLabel('Amount for New laptop')).toHaveCount(0)

  await laptop.getByRole('button', { name: 'Add or withdraw' }).click()
  const amount = laptop.getByLabel('Amount for New laptop')
  await expect(amount).toBeFocused()
  await amount.pressSequentially('30000')
  await laptop.getByRole('button', { name: 'Add savings' }).click()

  await expect(page.getByText('You reached “New laptop”!')).toBeVisible()
  await expect(laptop).toContainText('RM 4,500.00 of RM 4,500.00')
  await expect(amount).toHaveCount(0) // folded away again
  expect(db.tables.savings_goals.find((g) => g.id === 'g2')?.current_amount).toBe(4500)
})

test('withdrawing more than is saved is refused', async ({ page, db }) => {
  await page.goto('/goals')
  const trip = card(page, 'Raya trip') // RM 1,150 saved
  await trip.getByRole('button', { name: 'Add or withdraw' }).click()
  await trip.getByRole('button', { name: 'Withdraw', exact: true }).first().click()
  await expect(trip).toContainText('You can withdraw up to RM 1,150.00.')

  await trip.getByLabel('Amount for Raya trip').pressSequentially('200000')
  await trip.locator('button[type=submit]').click()
  await expect(trip).toContainText('You can withdraw at most RM 1,150.00.')
  expect(db.tables.savings_goals.find((g) => g.id === 'g3')?.current_amount).toBe(1150)

  await trip.getByRole('button', { name: 'Cancel' }).click()
  await expect(trip.getByLabel('Amount for Raya trip')).toHaveCount(0)
  await expect(trip.getByRole('button', { name: 'Add or withdraw' })).toBeVisible()
})

test('when linked transfers fail to load, progress is flagged and can’t be changed', async ({ page, db }, testInfo) => {
  // only the request for transfers linked to goals fails (a page route goes before the fake database)
  const linksRequest = (url: URL) => url.pathname.endsWith('/rest/v1/transactions') && url.searchParams.get('goal_id') === 'not.is.null'
  // a 500, not a 503: the database client retries a 503 for several seconds before giving up
  await page.route(linksRequest, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"internal error"}' }))

  await page.goto('/goals')
  await expect(page.getByText('Couldn’t load the transfers linked to your goals')).toBeVisible()
  const fund = card(page, 'Emergency fund') // RM 9,600 typed in + RM 500 transfer linked to it
  await expect(fund).toContainText('RM 9,600.00 of RM 24,000.00') // only the hand-entered part is known
  await expect(fund.getByRole('button', { name: 'Add or withdraw' })).toBeDisabled()

  // other changes still save, without rewriting the amount saved
  await fund.getByRole('button', { name: 'Edit Emergency fund' }).click()
  const form = card(page, 'Edit “Emergency fund”')
  await expect(form.getByLabel('Already saved (RM)')).toBeDisabled()
  await form.getByLabel('Goal name').fill('Rainy day fund')
  await form.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Goal updated')).toBeVisible()
  const saved = db.tables.savings_goals.find((g) => g.id === 'g1')
  expect(saved?.name).toBe('Rainy day fund')
  expect(saved?.current_amount).toBe(9600)
  expect(db.log.some((r) => r.method === 'PATCH' && r.table === 'savings_goals' && (r.body ?? '').includes('current_amount'))).toBe(false)

  // the Dashboard doesn't show the incomplete total either (the tile is hidden on phones)
  if (!isPhone(testInfo)) {
    await page.goto('/')
    const tile = page.locator('main a', { hasText: 'In savings goals' })
    await expect(tile).toContainText('—')
    await expect(tile).toContainText('Couldn’t load linked transfers')
  }

  // once the transfers load again, the full progress is back
  await page.unroute(linksRequest)
  await page.goto('/goals')
  const renamed = card(page, 'Rainy day fund')
  await expect(renamed).toContainText('RM 10,100.00 of RM 24,000.00')
  await expect(renamed.getByRole('button', { name: 'Add or withdraw' })).toBeEnabled()
  await expect(page.getByText('Couldn’t load the transfers linked to your goals')).toHaveCount(0)
})
