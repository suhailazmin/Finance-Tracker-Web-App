import { describe, expect, it } from 'vitest'
import { balancesOf, netWorthOf } from './accounts'
import { spentByCategory } from './budget'
import { forecastMonth } from './forecast'
import { linkedAmounts, withLinked } from './goalLinks'
import { sumRM, toSen } from './money'
import { countsAsTransfer, flowOf, forTotals, kindsOf, monthlyTotalsOf, spendingByCategory, spendingByDay, totalsOf } from './totals'
import { spentPerCategory } from './reminders'
import type { Account, Category, RecurringTransaction, SavingsGoal, Transaction } from './types'

// Do the numbers agree with each other? Every figure Monetra shows is worked out here with the
// same functions the screens use, from one set of transactions:
//   dashboard tiles and Transactions totals      totalsOf
//   6-month trend and "vs last month"            monthlyTotalsOf
//   spending by category chart, daily chart      spendingByCategory, spendingByDay (from forTotals)
//   budgets                                      spentByCategory (from forTotals)
//   budget reminders (daily job)                 spentPerCategory
//   month-end forecast, per-budget forecasts     forecastMonth (from forTotals)
//   account balances and net worth               balancesOf, netWorthOf
//   savings goal progress                        linkedAmounts, withLinked
// First one month worked out by hand, then thousands of random months checked against rules
// that must always hold.

const categories: Category[] = [
  { id: 'food', name: 'Food & Drinks', type: 'expense', color: null, kind: 'normal' },
  { id: 'shopping', name: 'Shopping', type: 'expense', color: null, kind: 'normal' },
  { id: 'housing', name: 'Housing', type: 'expense', color: null, kind: 'normal' },
  { id: 'bills', name: 'Bills & Utilities', type: 'expense', color: null, kind: 'normal' },
  { id: 'old', name: 'Before the kind column', type: 'expense', color: null }, // no kind: normal
  { id: 'savings', name: 'Savings & Investments', type: 'expense', color: null, kind: 'transfer' },
  { id: 'card-payment', name: 'Credit Card Payment', type: 'expense', color: null, kind: 'transfer' },
  { id: 'salary', name: 'Salary', type: 'income', color: null, kind: 'normal' },
  { id: 'freelance', name: 'Freelance & Side Income', type: 'income', color: null, kind: 'normal' },
  { id: 'from-savings', name: 'Transfer from Savings', type: 'income', color: null, kind: 'transfer' },
  { id: 'refund', name: 'Refund', type: 'income', color: null, kind: 'refund' },
]
const kinds = kindsOf(categories)
const spendingCategories = ['food', 'shopping', 'housing', 'bills', 'old']

const account = (id: string, type: Account['type'], opening_balance: number): Account => ({
  id,
  name: id,
  type,
  opening_balance,
  opening_date: '2026-12-01',
  color: null,
  archived: false,
})
const accounts = [account('maybank', 'bank', 2000), account('tng', 'ewallet', 80), account('visa', 'credit_card', -450), account('asb', 'savings', 10000)]
const goals: SavingsGoal[] = [
  { id: 'emergency', name: 'Emergency fund', target_amount: 24000, current_amount: 5000, target_date: null },
  { id: 'raya', name: 'Raya trip', target_amount: 3000, current_amount: 300, target_date: null },
]

let n = 0
const tx = (date: string, description: string, amount: number, type: Transaction['type'], extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${n++}`,
  date: `2026-12-${date.padStart(2, '0')}`,
  description,
  amount,
  type,
  category_id: null,
  source: 'manual',
  account_id: null,
  to_account_id: null,
  goal_id: null,
  ...extra,
})
const bill = (description: string, amount: number, extra: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  id: `r${n++}`,
  description,
  amount,
  type: 'expense',
  category_id: 'bills',
  day_of_month: 25,
  start_month: '2026-01-01',
  last_month: '2026-11-01',
  auto_add: true,
  active: true,
  ...extra,
})

// 10 December 2026: 10 days recorded, 21 to go
const today = new Date(2026, 11, 10)

// Everything a screen shows for one month of transactions
function everyFigure(transactions: Transaction[], recurring: RecurringTransaction[] = [], goalList = goals, accountList = accounts) {
  const counted = forTotals(transactions, kinds)
  // what the dashboard and budgets give the forecast: recurring transfers aren't bills
  const recurringBills = recurring.filter((r) => !countsAsTransfer(r, kinds))
  const totals = totalsOf(transactions, kinds)
  const balances = balancesOf(accountList, transactions)
  return {
    totals,
    counted,
    trend: monthlyTotalsOf(transactions, kinds, ['2026-11', '2026-12'])[1],
    byCategory: spendingByCategory(counted),
    byDay: spendingByDay(counted),
    budgets: spentByCategory(counted),
    reminders: spentPerCategory(transactions, kinds),
    forecast: forecastMonth(counted, recurringBills, today),
    forecastFor: (categoryId: string) => forecastMonth(counted, recurringBills, today, categoryId),
    balances,
    netWorth: netWorthOf(accountList, balances),
    goals: withLinked(goalList, linkedAmounts(transactions)),
  }
}

describe('a month worked out by hand', () => {
  const month = [
    tx('1', 'Salary', 5200, 'income', { category_id: 'salary', account_id: 'maybank' }),
    tx('1', 'Rent', 1200, 'expense', { category_id: 'housing', account_id: 'maybank', source: 'recurring' }),
    tx('2', 'Into ASB', 500, 'expense', { account_id: 'maybank', to_account_id: 'asb', goal_id: 'emergency' }),
    tx('2', 'Tabung Haji', 200, 'expense', { category_id: 'savings', account_id: 'maybank', goal_id: 'raya' }),
    tx('3', 'Jaya Grocer', 186.4, 'expense', { category_id: 'food', account_id: 'visa' }),
    tx('4', 'Mamak', 23.5, 'expense', { category_id: 'food', account_id: 'tng' }),
    tx('5', 'Visa bill', 450, 'expense', { account_id: 'maybank', to_account_id: 'visa' }),
    tx('6', 'Uniqlo', 259.9, 'expense', { category_id: 'shopping', account_id: 'visa' }),
    tx('7', 'Parking', 4, 'expense', { account_id: 'tng' }),
    tx('8', 'Back from savings', 150, 'income', { category_id: 'from-savings', account_id: 'maybank', goal_id: 'emergency' }),
    tx('9', 'Uniqlo return', 59.9, 'income', { category_id: 'refund', account_id: 'visa' }),
  ]
  const recurring = [
    bill('Rent', 1200, { category_id: 'housing', day_of_month: 1, last_month: '2026-12-01' }), // added already
    bill('Unifi', 139), // still to come
    bill('ASB monthly', 300, { category_id: 'savings' }), // a transfer, not a bill
    bill('Netflix', 55, { active: false }), // paused
  ]
  const f = everyFigure(month, recurring)

  it('monthly income and spending: transfers left out, the refund taken off', () => {
    // spending 1200 + 186.40 + 23.50 + 259.90 + 4 = 1673.80; refund 59.90
    expect(f.totals).toEqual({
      income: 5200,
      spending: 1673.8,
      refunds: 59.9,
      expenses: 1613.9,
      surplus: 3586.1,
      transfersOut: 1150, // card bill 450, ASB 500, Tabung Haji 200
      transfersIn: 150,
    })
    // the 6-month trend shows December exactly as the tiles do
    expect(f.trend).toEqual({ month: '2026-12', income: 5200, expenses: 1613.9 })
  })

  it('charts and budgets: card purchases count once, paying the card bill not at all', () => {
    expect(Object.fromEntries(f.byCategory)).toEqual({ housing: 1200, food: 209.9, shopping: 259.9, '': 4 })
    expect(Object.fromEntries(f.budgets)).toEqual({ housing: 1200, food: 209.9, shopping: 259.9 })
    // and the daily reminders see the same, so they never warn about a budget the app shows as fine
    expect(Object.fromEntries(f.reminders)).toEqual(Object.fromEntries(f.budgets))
    expect(Object.fromEntries(f.byDay)).toEqual({ '2026-12-01': 1200, '2026-12-03': 186.4, '2026-12-04': 23.5, '2026-12-06': 259.9, '2026-12-07': 4 })
  })

  it('month-end forecast: rent and the refund are not repeated as a daily rate', () => {
    // everyday purchases 186.40 + 23.50 + 259.90 + 4 = 473.80 over 10 days = 47.38 a day × 21 days left
    expect(f.forecast).toMatchObject({
      spent: 1613.9,
      everydaySpent: 473.8,
      recurringSpent: 1200,
      refunds: 59.9,
      everydayRate: 47.38,
      upcomingRecurring: 139, // Unifi; not the ASB transfer, not paused Netflix, not rent again
    })
    expect(toSen(f.forecast.everydayRest)).toBe(toSen(47.38 * 21)) // 994.98
    expect(toSen(f.forecast.projected)).toBe(toSen(1613.9 + 994.98 + 139)) // 2747.88
  })

  it('account balances and net worth', () => {
    expect(Object.fromEntries(f.balances)).toEqual({
      maybank: 5000, // 2000 + 5200 − 1200 − 500 − 200 − 450 + 150
      tng: 52.5, // 80 − 23.50 − 4
      visa: -386.4, // −450 − 186.40 − 259.90 + 450 paid + 59.90 refunded
      asb: 10500, // 10000 + 500
    })
    expect(f.netWorth).toEqual({ assets: 15552.5, owed: 386.4, netWorth: 15166.1 })
  })

  it('savings goals: money put in counts up, money taken out counts down', () => {
    expect(f.goals.map((g) => [g.id, g.current_amount])).toEqual([
      ['emergency', 5350], // 5000 + 500 − 150
      ['raya', 500], // 300 + 200
    ])
  })
})

// ---------------------------------------------------------------- random months

// small seeded generator, so a failure can be replayed
function random(seed: number) {
  let s = seed
  const next = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  const pick = <T,>(list: T[]) => list[int(0, list.length - 1)]
  const money = (max: number) => int(1, max * 100) / 100 // whole sen
  return { next, int, pick, money, chance: (p: number) => next() < p }
}
type Random = ReturnType<typeof random>
const day = (r: Random) => String(r.int(1, 31))
const anyAccount = (r: Random) => r.pick(['maybank', 'tng', 'visa', null])

const purchase = (r: Random) =>
  tx(day(r), 'Purchase', r.money(400), 'expense', {
    category_id: r.pick([...spendingCategories, null]),
    account_id: anyAccount(r),
    source: r.chance(0.15) ? 'recurring' : 'manual',
  })
const income = (r: Random) => tx(day(r), 'Income', r.money(6000), 'income', { category_id: r.pick(['salary', 'freelance', null]), account_id: r.pick(['maybank', null]) })
const refund = (r: Random) => tx(day(r), 'Refund', r.money(300), 'income', { category_id: 'refund', account_id: anyAccount(r) })
// every way Monetra records money moving between your own accounts
function transfer(r: Random): Transaction {
  const amount = r.money(2000)
  switch (r.int(0, 5)) {
    case 0: {
      // a move between two accounts (Accounts page), sometimes into savings for a goal
      const from = r.pick(['maybank', 'tng', 'visa', 'asb'])
      const to = r.pick(['maybank', 'tng', 'visa', 'asb'].filter((a) => a !== from))
      return tx(day(r), 'Move', amount, r.chance(0.8) ? 'expense' : 'income', { account_id: from, to_account_id: to, goal_id: to === 'asb' && r.chance(0.5) ? r.pick(['emergency', 'raya']) : null })
    }
    case 1: // paying the credit card bill from the bank
      return tx(day(r), 'Card bill', amount, 'expense', { account_id: 'maybank', to_account_id: 'visa' })
    case 2: // into savings or investments, sometimes for a goal
      return tx(day(r), 'Savings', amount, 'expense', { category_id: 'savings', account_id: r.pick(['maybank', null]), goal_id: r.chance(0.5) ? r.pick(['emergency', 'raya']) : null })
    case 3: // a card bill recorded as a category only
      return tx(day(r), 'CC payment', amount, 'expense', { category_id: 'card-payment', account_id: r.pick(['maybank', null]) })
    case 4: // filed under an everyday category, but moved to your own account or into a goal
      return tx(day(r), 'Moved', amount, 'expense', {
        category_id: r.pick(spendingCategories),
        account_id: 'maybank',
        ...(r.chance(0.5) ? { goal_id: r.pick(['emergency', 'raya']) } : { to_account_id: r.pick(['asb', 'visa']) }),
      })
    default: // taken back out of savings, sometimes from a goal
      return tx(day(r), 'From savings', amount, 'income', { category_id: 'from-savings', account_id: r.pick(['maybank', null]), goal_id: r.chance(0.5) ? r.pick(['emergency', 'raya']) : null })
  }
}
const recurringItems = (r: Random) =>
  Array.from({ length: r.int(0, 5) }, () =>
    bill('Bill', r.money(1500), {
      category_id: r.pick([...spendingCategories, 'savings', null]),
      last_month: r.pick(['2026-11-01', '2026-12-01', null]),
      active: r.chance(0.85),
      start_month: r.pick(['2026-01-01', '2027-01-01']),
      goal_id: r.chance(0.2) ? 'emergency' : null,
    })
  )
const many = (r: Random, make: (r: Random) => Transaction, max: number) => Array.from({ length: r.int(0, max) }, () => make(r))
function randomMonth(seed: number) {
  const r = random(seed)
  return {
    r,
    purchases: many(r, purchase, 25),
    incomes: many(r, income, 4),
    refunds: many(r, refund, 3),
    transfers: many(r, transfer, 8),
    recurring: recurringItems(r),
  }
}
const shuffle = <T,>(r: Random, list: T[]) => [...list].sort(() => r.next() - 0.5)
const RUNS = 2000
const seeds = Array.from({ length: RUNS }, (_, i) => i + 1)
const sen = (rm: number) => toSen(rm)
const senSum = (list: Transaction[]) => list.reduce((s, t) => s + sen(t.amount), 0)

describe(`${RUNS} random months`, () => {
  it('income, spending and refunds add up exactly, to the sen', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const { totals } = everyFigure([...m.purchases, ...m.incomes, ...m.refunds, ...m.transfers])
      expect(sen(totals.income), `seed ${seed}`).toBe(senSum(m.incomes))
      expect(sen(totals.spending), `seed ${seed}`).toBe(senSum(m.purchases))
      expect(sen(totals.refunds), `seed ${seed}`).toBe(senSum(m.refunds))
      expect(sen(totals.expenses), `seed ${seed}`).toBe(senSum(m.purchases) - senSum(m.refunds))
      expect(sen(totals.surplus), `seed ${seed}`).toBe(senSum(m.incomes) - senSum(m.purchases) + senSum(m.refunds))
    }
  })

  it('every screen agrees: tiles, trend, charts, budgets and forecast', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const f = everyFigure([...m.purchases, ...m.incomes, ...m.refunds, ...m.transfers], m.recurring)
      const at = `seed ${seed}`
      expect(f.trend, at).toEqual({ month: '2026-12', income: f.totals.income, expenses: f.totals.expenses })
      // the category chart and daily chart show spending before refunds; the tiles show it after
      expect(sen(sumRM(f.byCategory.values())), at).toBe(sen(f.totals.spending))
      expect(sen(sumRM(f.byDay.values())), at).toBe(sen(f.totals.spending))
      expect(sen(f.totals.spending) - sen(f.totals.refunds), at).toBe(sen(f.totals.expenses))
      // a budget's spent is its bar in the category chart, and what its forecast starts from
      for (const id of spendingCategories) {
        expect(f.budgets.get(id) ?? 0, at).toBe(f.byCategory.get(id) ?? 0)
        expect(sen(f.forecastFor(id).spent), at).toBe(sen(f.budgets.get(id) ?? 0))
      }
      // the budget reminders count exactly what the Budgets page shows
      expect(Object.fromEntries(f.reminders), at).toEqual(Object.fromEntries(f.budgets))
      // the forecast starts from the month's expenses
      expect(sen(f.forecast.spent), at).toBe(sen(f.totals.expenses))
    }
  })

  it('transfers, card bills and savings never change income, spending, budgets, charts or the forecast', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const base = [...m.purchases, ...m.incomes, ...m.refunds]
      const without = everyFigure(base, m.recurring)
      const withTransfers = everyFigure(shuffle(m.r, [...base, ...m.transfers]), m.recurring)
      const at = `seed ${seed}`
      expect(withTransfers.totals.income, at).toBe(without.totals.income)
      expect(withTransfers.totals.expenses, at).toBe(without.totals.expenses)
      expect(withTransfers.trend, at).toEqual(without.trend)
      expect(withTransfers.byCategory, at).toEqual(without.byCategory)
      expect(withTransfers.byDay, at).toEqual(without.byDay)
      expect(withTransfers.budgets, at).toEqual(without.budgets)
      expect(withTransfers.reminders, at).toEqual(without.reminders)
      expect(sen(withTransfers.forecast.projected), at).toBe(sen(without.forecast.projected))
      // and the money moved is reported as transfers
      const out = m.transfers.filter((t) => flowOf(t, kinds) === 'transfer-out')
      const back = m.transfers.filter((t) => flowOf(t, kinds) === 'transfer-in')
      expect(sen(withTransfers.totals.transfersOut), at).toBe(senSum(out))
      expect(sen(withTransfers.totals.transfersIn), at).toBe(senSum(back))
    }
  })

  it('a refund lowers expenses and the month-end forecast by exactly its amount, never more', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const base = [...m.purchases, ...m.incomes, ...m.transfers]
      const without = everyFigure(base, m.recurring)
      const withRefunds = everyFigure([...base, ...m.refunds], m.recurring)
      const refunded = senSum(m.refunds)
      const at = `seed ${seed}`
      expect(sen(without.totals.expenses) - sen(withRefunds.totals.expenses), at).toBe(refunded)
      // (the forecast has fractions of a sen from the daily rate, so compare the difference itself)
      expect(without.forecast.projected - withRefunds.forecast.projected, at).toBeCloseTo(refunded / 100, 6)
      // the forecast never expects less than what's spent so far plus bills still to come
      expect(sen(withRefunds.forecast.projected), at).toBeGreaterThanOrEqual(sen(withRefunds.forecast.spent + withRefunds.forecast.upcomingRecurring))
    }
  })

  it('net worth changes only with money in and out, never with transfers between your accounts', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const all = shuffle(m.r, [...m.purchases, ...m.incomes, ...m.refunds, ...m.transfers])
      const f = everyFigure(all)
      // worked out a second, independent way: opening balances, plus income and refunds into an
      // account, minus spending (and money sent somewhere untracked) out of one
      const opening = accounts.reduce((s, a) => s + sen(a.opening_balance), 0)
      const inOut = all.filter((t) => t.account_id && !t.to_account_id).reduce((s, t) => s + (t.type === 'income' ? 1 : -1) * sen(t.amount), 0)
      const at = `seed ${seed}`
      expect(sen(f.netWorth.netWorth), at).toBe(opening + inOut)
      expect(sen(f.netWorth.assets) - sen(f.netWorth.owed), at).toBe(sen(f.netWorth.netWorth))
      // the credit card: what it owes goes up with purchases on it, down with payments and refunds
      const onCard = all.filter((t) => t.account_id === 'visa' || t.to_account_id === 'visa')
      const card = onCard.reduce((s, t) => {
        if (t.to_account_id === 'visa') return s + sen(t.amount) // paid towards it
        if (t.to_account_id) return s - sen(t.amount) // moved out of it
        return s + (t.type === 'income' ? 1 : -1) * sen(t.amount)
      }, sen(-450))
      expect(sen(f.balances.get('visa')!), at).toBe(card)
    }
  })

  it('goal progress is what was put in minus what was taken out, and never also counted as spending', () => {
    for (const seed of seeds) {
      const m = randomMonth(seed)
      const all = [...m.purchases, ...m.incomes, ...m.refunds, ...m.transfers]
      const f = everyFigure(all)
      for (const goal of goals) {
        const linked = all.filter((t) => t.goal_id === goal.id)
        const expected = sen(goal.current_amount) + linked.reduce((s, t) => s + (t.type === 'income' ? -1 : 1) * sen(t.amount), 0)
        expect(sen(f.goals.find((g) => g.id === goal.id)!.current_amount), `seed ${seed}`).toBe(expected)
        for (const t of linked) expect(['transfer-out', 'transfer-in'], `seed ${seed}`).toContain(flowOf(t, kinds))
      }
    }
  })

  it('the order transactions arrive in changes nothing', () => {
    for (const seed of seeds.slice(0, 300)) {
      const m = randomMonth(seed)
      const all = [...m.purchases, ...m.incomes, ...m.refunds, ...m.transfers]
      const a = everyFigure(all, m.recurring)
      const b = everyFigure(shuffle(m.r, all), m.recurring)
      expect(b.totals).toEqual(a.totals)
      expect(b.byCategory).toEqual(a.byCategory)
      expect(b.balances).toEqual(a.balances)
      expect(sen(b.forecast.projected)).toBe(sen(a.forecast.projected))
    }
  })

  it('months add up: the 6-month trend matches each month worked out on its own', () => {
    for (const seed of seeds.slice(0, 300)) {
      const r = random(seed)
      const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
      const byMonth = months.map((month) =>
        [...many(r, purchase, 10), ...many(r, income, 2), ...many(r, refund, 2), ...many(r, transfer, 4)].map((t) => ({ ...t, date: `${month}-${t.date.slice(8)}` }))
      )
      const trend = monthlyTotalsOf(byMonth.flat(), kinds, months)
      months.forEach((month, i) => {
        const { income, expenses } = totalsOf(byMonth[i], kinds)
        expect(trend[i], `seed ${seed} ${month}`).toEqual({ month, income, expenses })
      })
    }
  })
})

describe('edge cases', () => {
  it('a refund bigger than this month’s spending (for something bought last month)', () => {
    const f = everyFigure([
      tx('2', 'Groceries', 150, 'expense', { category_id: 'food' }),
      tx('3', 'Laptop returned', 3400, 'income', { category_id: 'refund' }),
    ])
    expect(f.totals.expenses).toBe(-3250)
    // 150 over 3 days... the forecast doesn't turn the refund into "negative spending" every day
    expect(f.forecast.everydayRate).toBe(15)
    expect(sen(f.forecast.projected)).toBe(sen(-3250 + 15 * 21))
  })

  it('a goal-linked savings transfer whose category is deleted stays a transfer, not spending', () => {
    // deleting "Savings & Investments" clears category_id; the goal link still says what it was
    const t = tx('2', 'Tabung Haji', 200, 'expense', { category_id: null, account_id: 'maybank', goal_id: 'raya' })
    const f = everyFigure([t])
    expect(f.totals.expenses).toBe(0)
    expect(f.totals.transfersOut).toBe(200)
    expect(f.goals.find((g) => g.id === 'raya')!.current_amount).toBe(500)
  })

  it('a recurring transfer linked to a goal isn’t treated as a bill by the forecast', () => {
    const plan = bill('Monthly to ASB', 500, { category_id: null, goal_id: 'emergency' })
    expect(everyFigure([], [plan]).forecast.upcomingRecurring).toBe(0)
  })

  it('a month with nothing in it', () => {
    const f = everyFigure([])
    expect(f.totals).toEqual({ income: 0, spending: 0, refunds: 0, expenses: 0, surplus: 0, transfersOut: 0, transfersIn: 0 })
    expect(f.forecast.projected).toBe(0)
    expect(f.netWorth.netWorth).toBe(11630)
  })
})
