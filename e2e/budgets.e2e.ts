// A budget's status and its month-end forecast agree, and match the Dashboard's priorities.
import { test, expect } from './test'

test('a budget heading over its limit says so', async ({ page }) => {
  await page.goto('/budgets')
  const card = (name: string) => page.locator('[data-slot=card]', { has: page.getByText(name, { exact: true }) })

  // Shopping: RM 199.90 of RM 400 (50%) on 11 December, on course to pass the limit
  const shopping = card('Shopping')
  await expect(shopping).toContainText('Heading over')
  await expect(shopping).not.toContainText('On track')
  await expect(shopping).toContainText(/About RM\s[\d,.]+ by month end at this pace, RM\s[\d,.]+ over the limit/)

  // Food: RM 55.90 of RM 500, nowhere near it
  const food = card('Food')
  await expect(food).toContainText('On track')
  await expect(food).not.toContainText('over the limit')

  // the Dashboard's priorities name the same budget
  await page.goto('/')
  await expect(page.locator('main')).toContainText('Shopping is heading over budget')
})

test('categories without a budget share one compact list, biggest spending first', async ({ page, db }) => {
  await page.goto('/budgets')
  const main = page.getByRole('main')
  const list = main.locator('[data-slot=card]', { has: page.getByRole('heading', { level: 2, name: 'No budget yet' }) })

  // Bills has spending and comes first; Others has none and comes last
  const rows = list.getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Bills')
  await expect(rows.nth(0)).toContainText(/RM\s[\d,.]+ spent/)
  await expect(rows.nth(1)).toContainText('Others')
  await expect(rows.nth(1)).toContainText('Nothing spent')
  await expect(main).not.toContainText('no limit')
  await expect(main.getByRole('button', { name: 'Change limit' })).toHaveCount(5)

  // setting a budget moves Bills out of the list into a card of its own
  await list.getByRole('button', { name: 'Set budget for Bills' }).click()
  await list.getByLabel('Monthly limit for Bills').fill('350.00')
  await list.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Bills budget saved')).toBeVisible()
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Others')
  const bills = main.locator('[data-slot=card]', { has: page.getByText('Bills', { exact: true }) })
  await expect(bills).toContainText('of RM 350.00')
  await expect(main.getByRole('button', { name: 'Change limit' })).toHaveCount(6)
  expect(db.tables.budgets.some((b) => b.category_id === 'c-bills' && b.limit_amount === 350)).toBe(true)
})
