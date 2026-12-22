// The Account page: on a computer a settings menu on the left, after shadcn-admin, with one part at a
// time; on a phone everything on one page.
import { test, expect, isPhone } from './test'

test('on a computer, the menu shows one part at a time, and the address keeps it', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'phones show every part')
  await page.goto('/account')
  const menu = page.getByRole('tablist', { name: 'Account settings' })
  await expect(menu.getByRole('tab')).toHaveText(['Sign-in', 'Reminders', 'Appearance', 'Your data'])
  // sign-in first: also where a "Forgot password?" link lands
  await expect(menu.getByRole('tab', { name: 'Sign-in' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('main').getByText('aisyah@example.com')).toBeVisible()
  await expect(page.getByLabel(/^New password/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Appearance' })).toHaveCount(0)

  await menu.getByRole('tab', { name: 'Appearance' }).click()
  await expect(page).toHaveURL(/\/account\?section=appearance$/)
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
  await expect(page.getByLabel(/^New password/)).toHaveCount(0)
  await page.reload()
  await expect(menu.getByRole('tab', { name: 'Appearance' })).toHaveAttribute('aria-selected', 'true')

  await menu.getByRole('tab', { name: 'Your data' }).click()
  await expect(page.getByRole('heading', { name: 'Download your data' })).toBeVisible()
  await menu.getByRole('tab', { name: 'Reminders' }).click()
  await expect(page.getByRole('heading', { name: 'Reminders' })).toBeVisible()
  await menu.getByRole('tab', { name: 'Sign-in' }).click()
  await expect(page).toHaveURL(/\/account$/)

  // an unknown part opens sign-in
  await page.goto('/account?section=nope')
  await expect(page.getByLabel(/^New password/)).toBeVisible()
})

test('on a phone, every part is on one page', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'phones only')
  await page.goto('/account')
  await expect(page.getByRole('tablist')).toHaveCount(0)
  for (const heading of ['Signed in as', 'Set or change password', 'Reminders', 'Appearance', 'Download your data'])
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
})
