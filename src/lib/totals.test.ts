import { describe, expect, it } from 'vitest'
import { forecastMonth } from './forecast'
import { amountLook, flowOf, forTotals, kindsOf, monthlyTotalsOf, totalsOf, totalsThroughDay } from './totals'
import { spentByCategory } from './budget'
import type { Category, Transaction } from './types'

const categories: Category[] = [
  { id: 'food', name: 'Food & Drinks', type: 'expense', color: null },
  { id: 'savings', name: 'Savings & Investments', type: 'expense', color: null, kind: 'transfer' },
  { id: 'card', name: 'Credit Card Payment', type: 'expense', color: null, kind: 'transfer' },
  { id: 'salary', name: 'Salary', type: 'income', color: null },
  { id: 'from-savings', name: 'Transfer from Savings', type: 'income', color: null, kind: 'transfer' },
  { id: 'refund', name: 'Refund', type: 'income', color: null, kind: 'refund' },
  { id: 'old', name: 'Before the kind column', type: 'expense', color: null }, // no kind yet: normal
]
const kinds = kindsOf(categories)

const tx = (amount: number, category_id: string | null, type: 'income' | 'expense' = 'expense'): Transaction => ({
  id: crypto.randomUUID(),
  date: '2026-11-10',
  description: 'Test',
  amount,
  type,
  category_id,
  source: 'manual',
})

// a month: salary in, food bought, RM 500 moved to savings, card bill paid, a refund, RM 200 back from savings
const month = [
  tx(5000, 'salary', 'income'),
  tx(300, 'food'),
  tx(500, 'savings'),
  tx(800, 'card'),
  tx(40, 'refund', 'income'),
  tx(200, 'from-savings', 'income'),
  tx(25, null),
]

describe('flowOf', () => {
  it('tells income, spending, transfers and refunds apart', () => {
    expect(month.map((t) => flowOf(t, kinds))).toEqual(['income', 'spending', 'transfer-out', 'transfer-out', 'refund', 'transfer-in', 'spending'])
  })

  it('counts a category without a kind (before the migration) as normal', () => {
    expect(flowOf(tx(10, 'old'), kinds)).toBe('spending')
    expect(flowOf(tx(10, 'unknown-id'), kinds)).toBe('spending')
  })
})

describe('totalsOf', () => {
  it('leaves transfers out of income and spending, and takes refunds off spending', () => {
    expect(totalsOf(month, kinds)).toEqual({
      income: 5000, // not the RM 200 from savings or the RM 40 refund
      spending: 325, // food and an uncategorized purchase; not savings or the card bill
      refunds: 40,
      expenses: 285,
      surplus: 4715,
      transfersOut: 1300,
      transfersIn: 200,
    })
  })

  it('treats everything as before when no category is a transfer or refund', () => {
    const plain = kindsOf(categories.map(({ kind: _kind, ...c }) => c))
    expect(totalsOf(month, plain)).toMatchObject({ income: 5240, expenses: 1625, transfersOut: 0, refunds: 0 })
  })
})

describe('forTotals', () => {
  const counted = forTotals(month, kinds)

  it('drops transfers and turns refunds into negative expenses', () => {
    expect(counted).toHaveLength(4) // salary, food, the refund and the uncategorized purchase
    expect(counted.find((t) => t.amount === -40)).toMatchObject({ type: 'expense', category_id: null })
  })

  it('keeps transfers out of budgets', () => {
    expect([...spentByCategory(counted).keys()]).toEqual(['food'])
  })

  it('keeps transfers out of the forecast and nets off refunds', () => {
    // 10 Nov: spending so far is RM 325 − RM 40 = RM 285
    expect(forecastMonth(counted, [], new Date(2026, 10, 10)).spent).toBe(285)
  })
})

describe('amountLook', () => {
  it('shows transfers with ⇄ in a neutral colour, refunds as money back', () => {
    expect(amountLook(tx(500, 'savings'), kinds)).toMatchObject({ sign: '⇄ ', className: 'text-muted-foreground' })
    expect(amountLook(tx(40, 'refund', 'income'), kinds)).toMatchObject({ sign: '+', label: 'Refund (lowers your spending)' })
    expect(amountLook(tx(300, 'food'), kinds)).toMatchObject({ sign: '−', label: 'Expense' })
  })
})

describe('totalsThroughDay', () => {
  const on = (date: string, t: Transaction) => ({ ...t, date })
  const november = [
    on('2026-11-01', tx(5200, 'salary', 'income')),
    on('2026-11-03', tx(120, 'food')),
    on('2026-11-11', tx(80, 'food')),
    on('2026-11-12', tx(300, 'food')), // the day after: not counted for "1–11 Nov"
    on('2026-11-05', tx(500, 'savings')), // a transfer, never counted
    on('2026-11-08', tx(30, 'refund', 'income')), // lowers spending
    on('2026-11-29', tx(650, 'salary', 'income')),
    on('2026-10-31', tx(999, 'food')), // another month
    on('2026-12-01', tx(999, 'food')),
  ]

  it('counts a month only up to that day, the same way as everywhere else', () => {
    expect(totalsThroughDay(november, kinds, '2026-11', 11)).toEqual({ month: '2026-11', income: 5200, expenses: 170 })
    expect(totalsThroughDay(november, kinds, '2026-11', 1)).toEqual({ month: '2026-11', income: 5200, expenses: 0 })
  })

  it('past the month’s last day, it’s the whole month', () => {
    const whole = monthlyTotalsOf(november, kinds, ['2026-11'])[0]
    expect(totalsThroughDay(november, kinds, '2026-11', 30)).toEqual(whole)
    expect(totalsThroughDay(november, kinds, '2026-11', 31)).toEqual(whole)
    expect(whole).toEqual({ month: '2026-11', income: 5850, expenses: 470 })
  })
})
