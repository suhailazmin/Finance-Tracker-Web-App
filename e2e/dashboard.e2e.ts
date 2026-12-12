// The Dashboard shows the right numbers for the sample month, greets you once, and keeps the
// forecast's workings folded away.
import { test, expect } from './test'
import { DECEMBER_EXPENSES, DECEMBER_INCOME } from './sampleData'
import type { Row } from './fakeDb'

test('this month’s totals leave out the transfer to savings', async ({ page }) => {
  await page.goto('/')
  const main = page.locator('main')
  await expect(main).toContainText(DECEMBER_INCOME)
  await expect(main).toContainText(DECEMBER_EXPENSES)
  await expect(main).toContainText('RM 500.00 of transfers not counted')
  // compared with the same days last month while December is in progress
  await expect(main).toContainText(/than 1–11 Nov|as 1–11 Nov/)
})

test('one greeting, by your first name, and your total balance', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('main section').first()
  await expect(hero).toContainText('Good afternoon, Aisyah')
  await expect(hero).toContainText('Total balance')
  await expect(hero).toContainText('Across 4 accounts')
  const text = await page.locator('body').innerText()
  expect(text.match(/Good (morning|afternoon|evening)|Welcome back/g)).toHaveLength(1)
})

test('each category bar is in its category’s colour', async ({ page, data }) => {
  await page.goto('/')
  const rows = page.locator('li[title]').filter({ has: page.locator('.bar-fill') })
  await expect(rows.first()).toBeVisible()
  const bars = await rows.evaluateAll((lis) =>
    lis.map((li) => ({
      name: li.querySelector('.rounded-full')?.parentElement?.textContent?.trim() ?? '',
      dot: getComputedStyle(li.querySelector('.rounded-full')!).backgroundColor,
      bar: getComputedStyle(li.querySelector('.bar-fill')!).backgroundColor,
    })),
  )
  const hex = (c: Row) => String(c.color)
  const rgb = (h: string) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`
  const colourOf = new Map(data.categories.map((c) => [String(c.name), rgb(hex(c))]))
  expect(bars.length).toBeGreaterThanOrEqual(5)
  for (const b of bars) {
    expect(b.bar, `${b.name}: bar matches its dot`).toBe(b.dot)
    expect(b.bar, `${b.name}: bar colour`).toBe(colourOf.get(b.name) ?? rgb('#7b8a82'))
  }
})

test('the forecast shows the estimate, with its workings one tap away', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('[data-slot=card]', { hasText: 'Month-end forecast' }).last()
  await expect(card).toContainText(/At this pace you’ll spend about\s*RM\s[\d,.]+/)
  await expect(card).toContainText('of this month’s income left at month end')
  await expect(card.getByText('Everyday spending so far')).toBeHidden()
  await card.getByText('How this is worked out').click()
  await expect(card.getByText('Everyday spending so far')).toBeVisible()
})
