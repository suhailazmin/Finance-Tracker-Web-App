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
