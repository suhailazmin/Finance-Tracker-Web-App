// Supabase returns at most 1,000 rows per request. A month with more than that must still add up.
import { test, expect } from './test'
import { categories } from './sampleData'

const PARKING = Array.from({ length: 1202 }, (_, i) => {
  const date = `2026-12-${String(1 + (i % 11)).padStart(2, '0')}`
  return { id: `p${i}`, date, description: `Parking ${i + 1}`, amount: 1, type: 'expense', category_id: 'c-others', source: 'manual', created_at: `${date}T09:00:00Z` }
})

test.use({ data: { categories: structuredClone(categories), transactions: PARKING }, maxRows: 1000 })

test('1,202 transactions in a month all count', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('main')).toContainText('RM 1,202.00')
})
