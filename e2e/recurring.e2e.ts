// Recurring items: on a phone the row opens its details, which has Pause, Edit and Delete;
// on a computer those are one click away on the row too.
import { test, expect, isPhone } from './test'

test('pause and resume a recurring bill', async ({ page, db }, testInfo) => {
  await page.goto('/recurring')
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Unifi fibre' })
  await expect(row).toContainText('Monthly on the 8th · Next: 8 Jan')
  const unifi = () => db.tables.recurring_transactions.find((r) => r.id === 'rec-unifi')

  if (!isPhone(testInfo)) {
    await row.getByRole('button', { name: 'Pause Unifi fibre' }).click()
    await expect(row).toContainText('Paused')
    expect(unifi()?.active).toBe(false)
    await row.getByRole('button', { name: 'Resume Unifi fibre' }).click()
    await expect(row).toContainText('Next: 8 Jan')
    expect(unifi()?.active).toBe(true)
    return
  }

  // no row of little buttons squeezing the schedule on a phone
  await expect(row.getByRole('button', { name: 'Pause Unifi fibre' })).toBeHidden()
  await row.getByRole('button', { name: /Unifi fibre/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Unifi fibre' })
  await expect(sheet).toContainText('Monthly on the 8th')
  await expect(sheet).toContainText('Fri, 8 Jan 2027')
  await expect(sheet).toContainText('Bills')

  await sheet.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Unifi fibre paused')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Resume' })).toBeVisible() // stays open, now paused
  expect(unifi()?.active).toBe(false)

  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  await expect(row).toContainText('Paused')
})

test('a recurring item opens for editing from its details', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'the details sheet is how a phone gets to Edit')
  await page.goto('/recurring')
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Rent' })
  await row.getByRole('button', { name: /Rent/ }).click()
  await page.getByRole('dialog', { name: 'Rent' }).getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
})
