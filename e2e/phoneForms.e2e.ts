// On a phone, Accounts, Savings goals, Auto-categorize and Categories show what you have first and fold their
// forms away until you ask for one, like Transactions. On a computer, those and Recurring open theirs
// in a panel from the right (the same steps: a button, #add, Close or Back).
import { test, expect, isPhone } from './test'

// panel: the form folds away on a computer too (in a panel); phone: false when only computers fold it
const forms = [
  { page: '/accounts', button: 'Add an account', form: '#add', heading: 'Add an account', panel: true },
  { page: '/accounts', button: 'Move money', form: '#move', heading: 'Move money', panel: true },
  { page: '/goals', button: 'New goal', form: '#add', heading: 'New goal', panel: true },
  { page: '/recurring', button: 'New recurring item', form: '#add', heading: 'New recurring item', panel: true, phone: false },
  { page: '/rules', button: 'Add a rule', form: '#add', heading: 'Add a rule', panel: true },
  { page: '/categories', button: 'Add a category', form: '#add', heading: 'New category', panel: true },
]

for (const f of forms) {
  test(`${f.page}: “${f.heading}” opens when asked for`, async ({ page }, testInfo) => {
    test.skip(isPhone(testInfo) && f.phone === false, 'its form is on the page on a phone')
    await page.goto(f.page)
    const form = page.locator(f.form)
    // the button that opens the form (not the form's own submit button, which may share its name)
    const button = page.getByRole('button', { name: f.button, exact: true }).and(page.locator(`:not(${f.form} *)`))

    if (!isPhone(testInfo) && !f.panel) {
      await expect(form.getByRole('heading', { level: 2, name: f.heading, exact: true })).toBeVisible()
      await expect(button).toBeHidden()
      return
    }
    await expect(form).toBeHidden()
    await button.click()
    await expect(page).toHaveURL(new RegExp(`${f.form}$`))
    await expect(form.getByRole('heading', { level: 2, name: f.heading, exact: true })).toBeVisible()
    await expect(form.locator(':focus')).toHaveCount(1) // ready to type

    await form.getByRole('button', { name: 'Close' }).click()
    await expect(form).toBeHidden()
    await expect(page).not.toHaveURL(/#/)

    // Back closes it too
    await button.click()
    await expect(form).toBeVisible()
    await page.goBack()
    await expect(form).toBeHidden()
  })
}

test('adding an account from the folded form', async ({ page, db }, testInfo) => {
  await page.goto('/accounts')
  await page.getByRole('button', { name: 'Add an account', exact: true }).click()
  const form = page.locator('#add')
  await form.getByLabel('Name').fill('CIMB savings')
  await form.locator('input[data-money]').pressSequentially('250000')
  await form.getByRole('button', { name: 'Add account' }).click()
  await expect(page.locator('main li', { hasText: 'CIMB savings' })).toBeVisible()
  expect(db.tables.accounts.some((a) => a.name === 'CIMB savings' && a.opening_balance === 2500)).toBe(true)
  // on a computer the panel closes once it's added
  if (!isPhone(testInfo)) await expect(form).toBeHidden()
})

test('on a computer, a new goal and a new recurring item are added from their panels', async ({ page, db }, testInfo) => {
  test.skip(isPhone(testInfo), 'computers only')
  await page.goto('/goals')
  await page.getByRole('button', { name: 'New goal', exact: true }).click()
  const goal = page.locator('#add')
  await goal.getByLabel('Goal name').fill('New phone')
  await goal.locator('input[data-money]').first().pressSequentially('300000')
  await goal.getByRole('button', { name: 'Create goal' }).click()
  await expect(goal).toBeHidden()
  await expect(page.locator('main [data-slot=card]', { hasText: 'New phone' })).toBeVisible()
  expect(db.tables.savings_goals.some((g) => g.name === 'New phone' && g.target_amount === 3000)).toBe(true)

  await page.goto('/recurring')
  await page.getByRole('button', { name: 'New recurring item', exact: true }).click()
  const item = page.locator('#add')
  await item.locator('input[data-money]').pressSequentially('4500')
  await item.getByLabel('Description').fill('Spotify')
  await item.getByRole('button', { name: /add|save/i }).last().click()
  await expect(item).toBeHidden()
  await expect(page.locator('main li', { hasText: 'Spotify' })).toBeVisible()
  expect(db.tables.recurring_transactions.some((r) => r.description === 'Spotify' && r.amount === 45)).toBe(true)
})

test('on a computer, a category and a rule are added from their panels', async ({ page, db }, testInfo) => {
  test.skip(isPhone(testInfo), 'computers only')
  await page.goto('/categories')
  await page.getByRole('button', { name: 'Add a category', exact: true }).click()
  const category = page.locator('#add')
  await category.getByLabel('Name').fill('Parking')
  await category.getByRole('button', { name: 'Add category' }).click()
  await expect(category).toBeHidden()
  await expect(page.locator('main li', { hasText: 'Parking' })).toBeVisible()
  const parking = db.tables.categories.find((c) => c.name === 'Parking')
  expect(parking?.type).toBe('expense')

  await page.goto('/rules')
  await page.getByRole('button', { name: 'Add a rule', exact: true }).click()
  const rule = page.locator('#add')
  await rule.getByLabel('Keyword', { exact: true }).fill('wilayah parking')
  await rule.getByRole('combobox', { name: /^Category/ }).selectOption({ label: 'Parking' })
  await rule.getByRole('button', { name: 'Add rule' }).click()
  await expect(rule).toBeHidden()
  await expect(page.getByRole('button', { name: 'Delete rule WILAYAH PARKING' })).toBeVisible()
  expect(db.tables.category_rules.some((r) => r.keyword === 'WILAYAH PARKING' && r.category_id === parking?.id)).toBe(true)
})

test('Auto-categorize on a phone: your rules before “Try it”', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'phone only')
  await page.goto('/rules')
  const top = async (name: string) => (await page.getByText(name, { exact: true }).first().boundingBox())?.y ?? NaN
  const [categorize, rules, tryIt] = [await top('Categorize past transactions'), await top('Your rules'), await top('Try it')]
  expect(categorize).toBeLessThan(rules)
  expect(rules).toBeLessThan(tryIt)
})

test('with no goals yet, the new-goal form is open on a phone, one click away on a computer', async ({ page }, testInfo) => {
  await page.route(/\/rest\/v1\/savings_goals/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) : route.fallback(),
  )
  await page.goto('/goals')
  if (!isPhone(testInfo)) {
    await expect(page.getByText('No goals yet')).toBeVisible()
    await page.getByRole('button', { name: 'Add your first goal' }).click()
  }
  await expect(page.locator('#add').getByText('New goal', { exact: true })).toBeVisible()
  if (isPhone(testInfo)) await expect(page.locator('#add').getByRole('button', { name: 'Close' })).toBeHidden()
})

test('Categories: suggestions fold into one line, and phones show your categories first', async ({ page, db }, testInfo) => {
  await page.goto('/categories')
  const banner = page.getByRole('button', { name: /suggested categories/ })
  await expect(banner).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Suggested categories' })).toHaveCount(0) // the list waits for a tap
  if (isPhone(testInfo)) {
    const top = async (name: string) => (await page.getByRole('heading', { name, exact: true }).boundingBox())?.y ?? NaN
    expect(await top('Expense categories')).toBeLessThan(await top('Income categories'))
    expect((await banner.boundingBox())?.y ?? NaN).toBeLessThan(await top('Expense categories'))
  }

  // open the list, add two of the suggestions
  const before = db.tables.categories.length
  await banner.click()
  const card = page.locator('[data-slot=card]', { has: page.getByRole('heading', { name: 'Suggested categories' }) })
  await expect(card).toBeVisible()
  const boxes = card.getByRole('checkbox')
  const total = await boxes.count()
  for (let i = 2; i < total; i++) await boxes.nth(i).click()
  await card.getByRole('button', { name: 'Add 2 categories' }).click()
  await expect(page.getByText('Added 2 categories')).toBeVisible()
  expect(db.tables.categories).toHaveLength(before + 2)

  // Close folds it back into the banner, now counting what's left
  await card.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: `${total - 2} suggested categories` })).toBeVisible()
})
