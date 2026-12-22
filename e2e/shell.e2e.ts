// The app's frame, after shadcn-admin: a sidebar on desktop that folds down to icons, search
// with Ctrl+K, and on phones the green header and bottom tab bar.
import { test, expect, isPhone } from './test'

test('the desktop sidebar groups the pages, marks the current one, and folds down to icons', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'phones use the bottom tab bar')
  await page.goto('/budgets')
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (const group of ['Overview', 'Money', 'Setup']) await expect(nav.getByText(group, { exact: true })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Budgets' })).toHaveAttribute('aria-current', 'page')
  await expect(nav.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current', 'page')
  // Accounts isn't mistaken for Account (your menu at the foot of the sidebar)
  await page.goto('/accounts')
  await expect(nav.getByRole('link', { name: 'Accounts' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveAttribute('data-active', 'false')
  await page.goto('/account')
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveAttribute('data-active', 'true')
  await page.goto('/budgets')

  // folded, only the icons are left (the labels fade out); each page is named on hover, and it
  // stays folded next time
  const sidebar = page.locator('[data-slot="sidebar"]')
  const label = nav.getByText('Overview', { exact: true })
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await page.getByRole('button', { name: 'Show or hide the sidebar' }).click()
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await expect(label).toHaveCSS('opacity', '0')
  await nav.getByRole('link', { name: 'Accounts' }).hover()
  await expect(page.getByRole('tooltip', { name: 'Accounts' })).toBeVisible()
  await page.reload()
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  await page.getByRole('button', { name: 'Show or hide the sidebar' }).click()
  await expect(sidebar).toHaveAttribute('data-state', 'expanded')
  await expect(label).toHaveCSS('opacity', '1')
})

test('search opens with Ctrl+K and goes to the page you pick', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'no keyboard shortcut on phones')
  await page.goto('/')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: 'Search Monetra' })
  await search.getByPlaceholder('Type a page or an action…').fill('budg')
  await expect(search.getByRole('option')).toHaveText([/Budgets/])
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/budgets$/)
  await expect(search).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Budgets' })).toBeVisible()

  // an action opens that page's form, in its panel
  await page.keyboard.press('Control+k')
  await search.getByPlaceholder('Type a page or an action…').fill('move money')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/accounts#move$/)
  await expect(page.getByRole('dialog', { name: 'Move money' })).toBeVisible()
})

test('on a phone, the search button opens the same menu; Add transaction opens the form', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'phones only')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Add transaction' })).toBeVisible() // the tab bar's + button
  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByRole('dialog', { name: 'Search Monetra' }).getByRole('option', { name: 'Add transaction', exact: true }).click()
  await expect(page).toHaveURL(/\/transactions#add$/)
  await expect(page.locator('#add')).toBeVisible()
})

test('signing out from the account menu asks first', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Sign out of Monetra?' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(new URL('/', testInfo.project.use.baseURL).href)
})
