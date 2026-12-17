// Adding, editing and deleting transactions, on a phone (history first, form on demand) and on
// desktop (form beside the history).
import { test, expect, isPhone } from './test'

test('add a transaction', async ({ page, db }, testInfo) => {
  await page.goto('/transactions')
  const form = page.locator('#add')
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()

  if (isPhone(testInfo)) {
    // history comes first; the + button opens the form
    await expect(form).toBeHidden()
    await page.getByRole('link', { name: 'Add transaction' }).click()
    await expect(page).toHaveURL(/#add$/)
  }
  await expect(form).toBeVisible()

  await form.locator('input[data-money]').fill('12.30')
  await form.getByLabel('Description').fill('Kopi O')
  await form.getByRole('button', { name: 'Add transaction' }).click()

  await expect(page.locator('main li', { hasText: 'Kopi O' })).toBeVisible()
  expect(db.tables.transactions.some((t) => t.description === 'Kopi O' && t.amount === 12.3)).toBe(true)

  if (isPhone(testInfo)) {
    // Back closes the form again
    await page.goBack()
    await expect(form).toBeHidden()
  }
})

test('edit and delete a transaction', async ({ page, db }, testInfo) => {
  await page.goto('/transactions')
  const row = (text: string) => page.locator('main li', { hasText: text }).first()

  if (isPhone(testInfo)) {
    // no icons on the row: tapping it opens the details, which have Edit and Delete
    await expect(page.getByRole('button', { name: 'Edit TNB electricity' })).toBeHidden()
    await row('TNB electricity').getByRole('button').first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Edit' }).click()
  } else {
    await page.getByRole('button', { name: 'Edit TNB electricity' }).click()
  }
  const editForm = page.locator('main li form')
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
    await page.getByRole('button', { name: 'Delete Unifi fibre' }).click()
  }
  await expect(page.locator('main li', { hasText: 'Unifi fibre' })).toHaveCount(0)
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

  // the type filter's default option is short enough to read in full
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
