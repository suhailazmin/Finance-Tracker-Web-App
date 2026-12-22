// The Dashboard shows the right numbers for the sample month, greets you once, and keeps the
// forecast's workings folded away.
import { test, expect, isPhone } from './test'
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

test('the forecast keeps its own height, with your accounts below it on desktop', async ({ page, db }, testInfo) => {
  // a bill set to ask first, so "Due to confirm" shows too
  db.tables.recurring_transactions.push({
    id: 'rec-gym', description: 'Gym', amount: 99, type: 'expense', category_id: 'c-others',
    day_of_month: 5, start_month: '2026-11-01', last_month: '2026-11-01', auto_add: false, active: true,
  })
  await page.goto('/')
  const card = (name: RegExp) => page.locator('[data-slot=card]', { has: page.getByRole('heading', { level: 2, name }) })
  await expect(card(/Your accounts/)).toBeVisible()
  await expect(page.locator('#due')).toBeVisible()
  const [priorities, forecast, accounts, due] = await Promise.all(
    [card(/Your priorities/), card(/Month-end forecast/), card(/Your accounts/), page.locator('#due')].map(async (l) => (await l.boundingBox())!),
  )
  const bottom = (b: { y: number; height: number }) => b.y + b.height

  if (isPhone(testInfo)) {
    // one column, in reading order
    expect(forecast.y).toBeGreaterThan(bottom(priorities))
    expect(due.y).toBeGreaterThan(bottom(forecast))
    expect(accounts.y).toBeGreaterThan(bottom(due))
    return
  }
  // the forecast is shorter than the priorities beside it, not stretched to match
  expect(forecast.y).toBe(priorities.y)
  expect(forecast.height).toBeLessThan(priorities.height)
  // your accounts fill the space under it, one gap below, in the same column
  expect(accounts.x).toBe(forecast.x)
  expect(accounts.y - bottom(forecast)).toBeLessThanOrEqual(24)
  expect(accounts.y).toBeLessThan(bottom(priorities))
  // bills to confirm follow, full width, below both columns
  expect(due.x).toBe(priorities.x)
  expect(due.y).toBeGreaterThan(Math.max(bottom(priorities), bottom(accounts)))
})

test('a change that rounds to 0.0% shows only its sentence, no chip', async ({ page, db }) => {
  const tile = (label: string) => page.locator('main [data-slot=card]', { has: page.getByText(label, { exact: true }) })

  // income matches the same days of November exactly
  await page.goto('/')
  await expect(tile('Income')).toContainText(/Same as 1–11 Nov/)
  await expect(tile('Income')).not.toContainText('%')
  // a real change keeps its chip
  await expect(tile('Expenses')).toContainText(/\d+\.\d%/)

  // RM 1 more on RM 5,200 is about 0.02%: the arrow and sentence stay, the chip doesn't
  db.tables.transactions.push({
    id: 'd-tiny', date: '2026-12-05', description: 'Interest', amount: 1, type: 'income', category_id: 'c-other-income', source: 'manual',
    import_hash: null, account_id: 'a-maybank', to_account_id: null, goal_id: null, created_at: '2026-12-05T09:00:00Z',
  })
  await page.reload()
  await expect(tile('Income')).toContainText('RM 1.00 more than 1–11 Nov')
  await expect(tile('Income')).not.toContainText('%')
})

test('an expense added for a later date counts once in the forecast, not in the daily pace', async ({ page, db }) => {
  const card = page.locator('#forecast')
  const rm = (text: string) => Number(text.replace(/[^\d.]/g, ''))
  const read = async () => ({
    projected: rm(await card.locator('.text-3xl').innerText()),
    spentSoFar: rm(await card.getByText(/^Spent so far/).innerText()),
  })

  await page.goto('/')
  await expect(card).toBeVisible()
  const before = await read()

  // RM 300 for the 20th, added on the 11th
  db.tables.transactions.push({
    id: 'd-later', date: '2026-12-20', description: 'Car service', amount: 300, type: 'expense', category_id: 'c-others', source: 'manual',
    import_hash: null, account_id: 'a-maybank', to_account_id: null, goal_id: null, created_at: '2026-12-11T09:00:00Z',
  })
  await page.reload()
  await expect(card).toBeVisible()
  const after = await read()

  expect(after.projected).toBe(before.projected + 300) // once, not RM 300 plus RM 300 ÷ 11 days × 20 days left
  expect(after.spentSoFar).toBe(before.spentSoFar) // it hasn't happened yet
  await card.getByText('How this is worked out').click()
  await expect(card).toContainText('Already added for later this month')
  await expect(card).toContainText('Car service (20 Dec)')
})

test('Overview first; Trends holds the longer view, and a refresh keeps it', async ({ page }) => {
  await page.goto('/')
  const tabs = page.getByRole('tablist', { name: 'Dashboard view' })
  await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  const heading = (name: string) => page.getByRole('heading', { level: 2, name })
  await expect(heading('Recent transactions')).toBeVisible()
  await expect(heading('Money in and out')).toHaveCount(0)

  await tabs.getByRole('tab', { name: 'Trends' }).click()
  await expect(page).toHaveURL(/\?view=trends$/)
  for (const name of ['Money in and out', 'Savings goals', 'Daily spending']) await expect(heading(name)).toBeVisible()
  await expect(heading('Recent transactions')).toHaveCount(0)

  await page.reload()
  await expect(tabs.getByRole('tab', { name: 'Trends' })).toHaveAttribute('aria-selected', 'true')
  await expect(heading('Daily spending')).toBeVisible()
  await tabs.getByRole('tab', { name: 'Overview' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(heading('Recent transactions')).toBeVisible()
})

test('on desktop, Add transaction sits beside the month', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'phones have the + in the tab bar')
  await page.goto('/')
  await page.locator('main').getByRole('link', { name: 'Add transaction' }).click()
  await expect(page).toHaveURL(/\/transactions#add$/)
  await expect(page.locator('#add')).toBeVisible()
})
