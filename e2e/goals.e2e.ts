// A goal card keeps adding and withdrawing behind one button.
import { test, expect } from './test'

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
