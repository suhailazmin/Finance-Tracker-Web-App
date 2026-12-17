// On a phone, Accounts, Savings goals, Auto-categorize and Categories show what you have first and fold their
// forms away until you ask for one, like Transactions. On a computer the forms are always there.
import { test, expect, isPhone } from './test'

const forms = [
  { page: '/accounts', button: 'Add an account', form: '#add', heading: 'Add an account' },
  { page: '/accounts', button: 'Move money', form: '#move', heading: 'Move money' },
  { page: '/goals', button: 'New goal', form: '#add', heading: 'New goal' },
  { page: '/rules', button: 'Add a rule', form: '#add', heading: 'Add a rule' },
  { page: '/categories', button: 'Add a category', form: '#add', heading: 'New category' },
]

for (const f of forms) {
  test(`${f.page}: “${f.heading}” opens when asked for on a phone`, async ({ page }, testInfo) => {
    await page.goto(f.page)
    const form = page.locator(f.form)
    // the button that opens the form (not the form's own submit button, which may share its name)
    const button = page.getByRole('button', { name: f.button, exact: true }).and(page.locator(`:not(${f.form} *)`))

    if (!isPhone(testInfo)) {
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
  test.skip(!isPhone(testInfo), 'phone only')
  await page.goto('/accounts')
  await page.getByRole('button', { name: 'Add an account', exact: true }).click()
  const form = page.locator('#add')
  await form.getByLabel('Name').fill('CIMB savings')
  await form.locator('input[data-money]').pressSequentially('250000')
  await form.getByRole('button', { name: 'Add account' }).click()
  await expect(page.locator('main li', { hasText: 'CIMB savings' })).toBeVisible()
  expect(db.tables.accounts.some((a) => a.name === 'CIMB savings' && a.opening_balance === 2500)).toBe(true)
})

test('Auto-categorize on a phone: your rules before “Try it”', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'phone only')
  await page.goto('/rules')
  const top = async (name: string) => (await page.getByText(name, { exact: true }).first().boundingBox())?.y ?? NaN
  const [categorize, rules, tryIt] = [await top('Categorize past transactions'), await top('Your rules'), await top('Try it')]
  expect(categorize).toBeLessThan(rules)
  expect(rules).toBeLessThan(tryIt)
})

test('with no goals yet, the new-goal form is open on a phone', async ({ page }) => {
  await page.route(/\/rest\/v1\/savings_goals/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) : route.fallback(),
  )
  await page.goto('/goals')
  await expect(page.locator('#add').getByText('New goal', { exact: true })).toBeVisible()
  await expect(page.locator('#add').getByRole('button', { name: 'Close' })).toBeHidden()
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
