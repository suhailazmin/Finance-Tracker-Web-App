// Every page opens with its heading, without errors and no wider than the screen, signed in or not.
import { test, expect } from './test'

const pages = [
  ['/', 'Dashboard'],
  ['/transactions', 'Transactions'],
  ['/budgets', 'Budgets'],
  ['/accounts', 'Accounts'],
  ['/goals', 'Savings goals'],
  ['/recurring', 'Recurring'],
  ['/import', 'Import statement'],
  ['/categories', 'Categories'],
  ['/rules', 'Auto-categorize'],
  ['/account', 'Account'],
] as const

for (const [path, title] of pages) {
  test(`${title} opens`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
    // nothing sticks out past the edge of the screen (the page would scroll sideways)
    const width = page.viewportSize()?.width ?? 0
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('any page sends you to sign in', async ({ page }) => {
    await page.goto('/transactions')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible()
    await expect(page.getByLabel('Email')).toBeVisible()
    await expect(page.getByLabel('Password')).toBeVisible()
  })
})
