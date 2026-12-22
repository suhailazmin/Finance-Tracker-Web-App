// Importing a bank statement: review, import, the reconciliation, and no duplicates the second time.
// Past imports keeps two statements from the same bank apart, and Remove takes out only one.
// Duplicates are per account: the same line on two accounts' statements is two transactions.
import { createHash } from 'node:crypto'
import path from 'node:path'
import { test, expect } from './test'

const STATEMENT = path.join(import.meta.dirname, 'files', 'statement.csv') // six made-up lines
const STATEMENT_B = path.join(import.meta.dirname, 'files', 'statement-b.csv') // four other made-up lines

test('import a statement, then the same one again', async ({ page, db }) => {
  const before = db.tables.transactions.length
  const review = page.locator('[data-slot=card]', { has: page.getByRole('heading', { name: '3. Review and import' }) })

  await page.goto('/import')
  await page.getByLabel('Add to account').selectOption({ label: 'Maybank' })
  await page.locator('input[type=file]').setInputFiles(STATEMENT)
  await expect(review).toContainText('6 lines in the file')
  await expect(review).toContainText(/6\s*Ready to import/)
  // auto-categorize rules fill in the category
  await expect(page.getByLabel('Category for PETRONAS SETIA')).toHaveValue('c-petrol')

  await page.getByRole('button', { name: 'Import 6 transactions' }).click()
  await expect(page.getByText('Imported 6 transactions')).toBeVisible()
  await expect(page.getByText('All 6 transactions found are accounted for: 6 imported and 0 skipped.')).toBeVisible()
  const imported = db.tables.transactions.slice(before)
  expect(imported).toHaveLength(6)
  expect(imported.every((t) => t.account_id === 'a-maybank' && t.import_hash)).toBe(true)

  // the same file again: every line is already in Monetra
  await page.reload()
  await page.locator('input[type=file]').setInputFiles(STATEMENT)
  await expect(review).toContainText(/0\s*Ready to import/)
  await expect(review).toContainText(/6\s*Already in Monetra/)
  expect(db.tables.transactions).toHaveLength(before + 6)
})

// Imports one file into the Maybank account, from a fresh Import page (the made-up files read as "Other bank")
async function importFile(page: import('@playwright/test').Page, file: string, count: number) {
  await page.goto('/import')
  await page.getByLabel('Add to account').selectOption({ label: 'Maybank' })
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: `Import ${count} transactions` }).click()
  await expect(page.getByText(`Imported ${count} transactions`)).toBeVisible()
}

const pastImports = (page: import('@playwright/test').Page) =>
  page.locator('[data-slot=card]', { has: page.getByRole('heading', { name: 'Past imports' }) })

test('two statements from the same bank, moments apart, stay two imports; removing one keeps the other', async ({ page, db }) => {
  const before = db.tables.transactions.length
  await importFile(page, STATEMENT, 6)
  await importFile(page, STATEMENT_B, 4) // seconds later: the old time rule would have merged them
  const ids = new Set(db.tables.transactions.slice(before).map((t) => t.import_batch_id))
  expect(ids.size).toBe(2)
  expect(ids.has(undefined)).toBe(false)

  await page.goto('/import')
  const rows = pastImports(page).getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Other bank · 4 transactions')
  await expect(rows.nth(1)).toContainText('Other bank · 6 transactions')

  // remove the newer statement only
  await rows.nth(0).getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Remove 4 transactions' }).click()
  await expect(page.getByText('Removed the Other bank import')).toBeVisible()
  await expect(rows).toHaveCount(1)
  await expect(rows.nth(0)).toContainText('Other bank · 6 transactions')
  const left = db.tables.transactions.slice(before)
  expect(left).toHaveLength(6)
  expect(left.some((t) => t.description === 'TNB ELECTRICITY')).toBe(false)
  expect(left.some((t) => t.description === 'PETRONAS SETIA')).toBe(true)
})

test.describe('before the import-batch migration has run', () => {
  test.use({ missingColumns: ['import_batch_id'] })

  test('importing and removing still work, the older way', async ({ page, db }) => {
    const before = db.tables.transactions.length
    await importFile(page, STATEMENT, 6)
    const imported = db.tables.transactions.slice(before)
    expect(imported).toHaveLength(6)
    expect(imported.every((t) => !('import_batch_id' in t))).toBe(true)

    await page.goto('/import')
    const rows = pastImports(page).getByRole('listitem')
    await expect(rows).toHaveCount(1)
    await rows.nth(0).getByRole('button', { name: 'Remove' }).click()
    await page.getByRole('button', { name: 'Remove 6 transactions' }).click()
    await expect(page.getByText('Removed the Other bank import')).toBeVisible()
    expect(db.tables.transactions).toHaveLength(before)
  })
})

test('the same statement in two accounts is two sets of transactions; the same account again is skipped', async ({ page, db }) => {
  const before = db.tables.transactions.length
  const review = page.locator('[data-slot=card]', { has: page.getByRole('heading', { name: '3. Review and import' }) })
  const choose = async (account: string) => {
    await page.goto('/import')
    await page.getByLabel('Add to account').selectOption({ label: account })
    await page.locator('input[type=file]').setInputFiles(STATEMENT)
  }

  await choose('Maybank')
  await page.getByRole('button', { name: 'Import 6 transactions' }).click()
  await expect(page.getByText('Imported 6 transactions')).toBeVisible()

  // another account's statement with the same six lines: all new
  await choose('Touch ’n Go')
  await expect(review).toContainText(/6\s*Ready to import/)
  await expect(review).toContainText(/0\s*Already in Monetra/)
  await page.getByRole('button', { name: 'Import 6 transactions' }).click()
  await expect(page.getByText('Imported 6 transactions')).toBeVisible()
  expect(db.tables.transactions.slice(before).filter((t) => t.account_id === 'a-tng')).toHaveLength(6)

  // the first account again: already there
  await choose('Maybank')
  await expect(review).toContainText(/0\s*Ready to import/)
  await expect(review).toContainText(/6\s*Already in Monetra/)
  expect(db.tables.transactions).toHaveLength(before + 12)
})

test('a line imported before accounts were in the fingerprint is still recognised in its account', async ({ page, db }) => {
  // PETRONAS SETIA, saved into Maybank with the fingerprint every import used before
  const legacy = createHash('sha256').update('2026-12-09|80.00|expense|petronas setia|1').digest('hex')
  db.tables.transactions.push({
    id: 'old-import', date: '2026-12-09', description: 'PETRONAS SETIA', amount: 80, type: 'expense', category_id: 'c-petrol', source: 'generic',
    import_hash: legacy, account_id: 'a-maybank', to_account_id: null, goal_id: null, created_at: '2026-12-10T09:00:00Z',
  })
  const review = page.locator('[data-slot=card]', { has: page.getByRole('heading', { name: '3. Review and import' }) })

  await page.goto('/import')
  await page.getByLabel('Add to account').selectOption({ label: 'Maybank' })
  await page.locator('input[type=file]').setInputFiles(STATEMENT)
  await expect(review).toContainText(/5\s*Ready to import/)
  await expect(review).toContainText(/1\s*Already in Monetra/)

  // into another account it's a purchase of its own
  await page.getByLabel('Add to account').selectOption({ label: 'Touch ’n Go' })
  await page.locator('input[type=file]').setInputFiles(STATEMENT)
  await expect(review).toContainText(/6\s*Ready to import/)
  await expect(review).toContainText(/0\s*Already in Monetra/)
})

test('on a computer, the rows to review are a table: tick all from its header, switch a row to income', async ({ page, db }, testInfo) => {
  test.skip((testInfo.project.use.viewport?.width ?? 0) < 1024, 'computers only')
  const before = db.tables.transactions.length
  await page.goto('/import')
  await page.locator('input[type=file]').setInputFiles(STATEMENT)
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveText(['', 'Date', 'Description', 'Type', 'Category', 'Amount'])
  await expect(table.getByRole('row')).toHaveCount(7) // the header and six lines

  // the header box unticks every row, then ticks them again
  await table.getByRole('checkbox', { name: 'Untick all rows' }).click()
  await expect(page.getByRole('button', { name: 'Import 0 transactions' })).toBeDisabled()
  await table.getByRole('checkbox', { name: 'Tick all rows' }).click()
  await expect(page.getByRole('button', { name: 'Import 6 transactions' })).toBeVisible()

  // one row: switched to income, and left out
  const petrol = table.getByRole('row', { name: /PETRONAS SETIA/ })
  await petrol.getByRole('button', { name: /Expense ⇄/ }).click()
  await expect(petrol.getByRole('button', { name: /Income ⇄/ })).toBeVisible()
  await expect(petrol).toContainText('+RM')
  await petrol.getByRole('checkbox', { name: 'Import PETRONAS SETIA' }).click()
  await page.getByRole('button', { name: 'Import 5 transactions' }).click()
  await expect(page.getByText('Imported 5 transactions')).toBeVisible()
  expect(db.tables.transactions.slice(before).some((t) => t.description === 'PETRONAS SETIA')).toBe(false)
})
