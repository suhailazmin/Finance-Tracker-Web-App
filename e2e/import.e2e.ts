// Importing a bank statement: review, import, the reconciliation, and no duplicates the second time.
import path from 'node:path'
import { test, expect } from './test'

const STATEMENT = path.join(import.meta.dirname, 'files', 'statement.csv') // six made-up lines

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
