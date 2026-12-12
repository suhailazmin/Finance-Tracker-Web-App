// Every page opens with its heading and without errors, signed in or not.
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
