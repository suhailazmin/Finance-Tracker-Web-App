// Adding, editing and deleting transactions, on a phone (history first, form on demand) and on
// desktop (a table, with the form in a panel that slides in).
import { test, expect, isPhone } from './test'
import type { Page, TestInfo } from '@playwright/test'

// a transaction's row: a list item on a phone, a table row on a computer
const rowOf = (page: Page, testInfo: TestInfo, text: string) =>
  page.locator(isPhone(testInfo) ? 'main li' : 'main tbody tr', { hasText: text })

test('add a transaction', async ({ page, db }, testInfo) => {
  await page.goto('/transactions')
  const form = page.locator('#add')
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()

  // history comes first; the + button (phones) or Add transaction (computers) opens the form
  await expect(form).toBeHidden()
  if (isPhone(testInfo)) await page.getByRole('link', { name: 'Add transaction' }).click()
  else await page.getByRole('button', { name: 'Add transaction' }).click()
  await expect(page).toHaveURL(/#add$/)
  await expect(form).toBeVisible()
  await expect(form.locator('input[data-money]')).toBeFocused()

  await form.locator('input[data-money]').fill('12.30')
  await form.getByLabel('Description').fill('Kopi O')
  await form.getByRole('button', { name: 'Add transaction' }).click()

  await expect(rowOf(page, testInfo, 'Kopi O')).toBeVisible()
  expect(db.tables.transactions.some((t) => t.description === 'Kopi O' && t.amount === 12.3)).toBe(true)

  if (isPhone(testInfo)) {
    // Back closes the form again
    await page.goBack()
    await expect(form).toBeHidden()
  } else {
    // the panel closes once it's added, and the address forgets #add
    await expect(form).toBeHidden()
    await expect(page).not.toHaveURL(/#add$/)
  }
})

test('edit and delete a transaction', async ({ page, db }, testInfo) => {
  await page.goto('/transactions')
  const row = (text: string) => rowOf(page, testInfo, text).first()

  if (isPhone(testInfo)) {
    // no icons on the row: tapping it opens the details, which have Edit and Delete
    await expect(page.getByRole('button', { name: 'Edit TNB electricity' })).toBeHidden()
    await row('TNB electricity').getByRole('button').first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click()
  } else {
    // each row's ⋯ menu has Edit and Delete; Edit opens the same panel as adding
    await page.getByRole('button', { name: 'Actions for TNB electricity' }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    await expect(page.getByRole('dialog', { name: 'Edit transaction' })).toBeVisible()
  }
  const editForm = page.locator(isPhone(testInfo) ? 'main li form' : '#add form')
  await expect(editForm.getByLabel('Description')).toHaveValue('TNB electricity')
  // as a person would: select the amount and type the new one (digits fill in from the right)
  const amount = editForm.locator('input[data-money]')
  await amount.click()
  await amount.press('ControlOrMeta+A')
  await amount.pressSequentially('17000')
  await expect(amount).toHaveValue('170.00')
  await editForm.getByRole('button', { name: /save/i }).click()
  await expect(row('TNB electricity')).toContainText('RM 170.00')
  expect(db.tables.transactions.find((t) => t.description === 'TNB electricity' && String(t.date).startsWith('2026-12'))?.amount).toBe(170)

  if (isPhone(testInfo)) {
    await row('Unifi fibre').getByRole('button').first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  } else {
    await expect(page.getByRole('dialog', { name: 'Edit transaction' })).toBeHidden()
    await page.getByRole('button', { name: 'Actions for Unifi fibre' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
  }
  await expect(rowOf(page, testInfo, 'Unifi fibre')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
})

test('the totals and filters fit their boxes on a phone', async ({ page }, testInfo) => {
  await page.goto('/transactions')
  const main = page.getByRole('main')
  const surplus = main.getByText(isPhone(testInfo) ? 'Surplus' : 'Monthly surplus', { exact: true })
  await expect(surplus).toBeVisible()

  // each tile's label sits on one line, as tall as its icon
  for (const label of ['Income', 'Expenses']) {
    const box = await main.getByText(label, { exact: true }).first().boundingBox()
    expect(box!.height).toBeLessThanOrEqual(32)
  }
  expect((await surplus.boundingBox())!.height).toBeLessThanOrEqual(20)

  // the type filter's default option is short enough to read in full (computers have filter buttons instead)
  if (!isPhone(testInfo)) return
  const type = main.getByLabel('Filter by type')
  await expect(type.locator('option:checked')).toHaveText('All types')
  const fits = await type.evaluate((el: HTMLSelectElement) => {
    const probe = document.createElement('span')
    probe.style.font = getComputedStyle(el).font
    probe.textContent = el.selectedOptions[0].text
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    const style = getComputedStyle(el)
    return width <= el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  })
  expect(fits).toBe(true)
})

test.describe('on a computer', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'phones keep the day-by-day list')

  test('the history is a table you can sort, and it pages past 20 rows', async ({ page, db }) => {
    for (let i = 1; i <= 15; i++) {
      db.tables.transactions.push({
        id: `extra-${i}`, date: '2026-12-02', description: `Parking ${i}`, amount: i, type: 'expense', category_id: 'c-others', source: 'manual',
        import_hash: null, account_id: null, to_account_id: null, goal_id: null, created_at: '2026-12-02T09:00:00Z',
      })
    }
    await page.goto('/transactions')
    const table = page.getByRole('table')
    const amounts = () => table.locator('tbody tr td:nth-child(5)').allInnerTexts()
    await expect(table.getByRole('columnheader', { name: 'Date' })).toHaveAttribute('aria-sort', 'descending')
    await expect(page.getByText(/^\d+ transactions$/)).toBeVisible()
    await expect(page.getByText('Page 1 of 2')).toBeVisible()
    await expect(table.locator('tbody tr')).toHaveCount(20)

    // biggest amount first, then smallest first
    await table.getByRole('button', { name: 'Amount' }).click()
    await expect(table.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'descending')
    const rm = (s: string) => Number(s.replace(/[^\d.]/g, ''))
    const desc = (await amounts()).map(rm)
    expect(desc).toEqual([...desc].sort((a, b) => b - a))
    await table.getByRole('button', { name: 'Amount' }).click()
    await expect(table.locator('tbody tr').first()).toContainText('RM 1.00')

    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(page.getByText('Page 2 of 2')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled()
    await page.getByLabel('Rows per page').selectOption('50')
    await expect(page.getByText('Page 1 of 1')).toBeVisible()
  })

  test('the filter buttons narrow the table, show what’s picked, and Reset clears them', async ({ page }) => {
    await page.goto('/transactions')
    await page.getByRole('button', { name: 'Category' }).click()
    await page.getByRole('option', { name: 'Groceries' }).click()
    await expect(page).toHaveURL(/category=c-groc(&|$)/)
    await expect(page.getByRole('button', { name: /^Category\s*Groceries$/ })).toBeVisible()
    const categories = await page.locator('main tbody tr td:nth-child(3)').allInnerTexts()
    expect(categories.length).toBeGreaterThan(0)
    for (const c of categories) expect(c.trim()).toBe('Groceries')
    await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible()

    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page).not.toHaveURL(/category=/)
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  })

  test('a row’s description opens its details', async ({ page }) => {
    await page.goto('/transactions')
    await page.locator('main tbody tr', { hasText: 'Lotus' }).getByRole('button', { name: 'Lotus’s', exact: true }).click()
    const details = page.getByRole('dialog')
    await expect(details).toContainText('Groceries')
    await details.getByRole('button', { name: 'Edit' }).click()
    await expect(page.getByRole('dialog', { name: 'Edit transaction' })).toBeVisible()
  })
})
