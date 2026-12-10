import { describe, expect, it } from 'vitest'
import { kindsOf } from './flow'
import { billsDueOn, remindersFor, spentPerCategory, type ReminderBill, type ReminderBudget, type ReminderSpend } from './reminders'

const bill = (description: string, day_of_month: number, over: Partial<ReminderBill> = {}): ReminderBill => ({
  id: description.toLowerCase(),
  description,
  amount: 165,
  type: 'expense',
  day_of_month,
  start_month: '2026-01-01',
  last_month: '2026-11-01',
  active: true,
  ...over,
})
const budget = (categoryName: string, spent: number, limit_amount = 500): ReminderBudget => ({ id: 'b-' + categoryName, category_id: 'c', limit_amount, categoryName, spent })

describe('billsDueOn', () => {
  const dec20 = new Date(2026, 11, 20)

  it('finds active bills due that day that haven’t been added for the month', () => {
    const bills = [bill('TNB', 20), bill('Unifi', 6), bill('Paused', 20, { active: false }), bill('Salary', 20, { type: 'income' }), bill('Already added', 20, { last_month: '2026-12-01' }), bill('Starts later', 20, { start_month: '2027-01-01' })]
    expect(billsDueOn(bills, dec20).map((b) => b.description)).toEqual(['TNB'])
  })

  it('puts the 31st on the last day of shorter months', () => {
    expect(billsDueOn([bill('Rent', 31, { last_month: '2026-10-01' })], new Date(2026, 10, 30)).length).toBe(1) // 30 Nov
    expect(billsDueOn([bill('Rent', 31)], new Date(2027, 1, 28)).length).toBe(1) // 28 Feb
    expect(billsDueOn([bill('Rent', 31)], new Date(2026, 11, 30)).length).toBe(0) // December has a 31st
  })
})

describe('remindersFor', () => {
  const today = new Date(2026, 11, 19) // the day before 20 Dec

  it('reminds about one bill due tomorrow, with its amount', () => {
    const [r] = remindersFor({ today, bills: [bill('TNB electricity', 20)], budgets: [] })
    expect(r).toEqual({ key: 'bill:tnb electricity:2026-12-20', kind: 'bill', title: 'TNB electricity is due tomorrow', body: 'RM 165.00. Make sure there’s enough in your account.', url: '/' })
  })

  it('groups several bills due tomorrow into one reminder', () => {
    const [r] = remindersFor({ today, bills: [bill('TNB', 20), bill('Air Selangor', 20, { amount: 45.5 })], budgets: [] })
    expect(r.title).toBe('2 bills are due tomorrow')
    expect(r.body).toBe('TNB, Air Selangor: RM 210.50 in all.')
  })

  it('warns at 90% of a budget, and again once it’s over', () => {
    const reminders = remindersFor({ today, bills: [], budgets: [budget('Food', 449), budget('Shopping', 450), budget('Groceries', 612.3, 600)] })
    expect(reminders.map((r) => [r.title, r.body])).toEqual([
      ['Shopping budget is almost used up', 'RM 50.00 left of RM 500.00 this month.'],
      ['Groceries budget is used up', 'You’ve spent RM 612.30 of your RM 600.00 limit this month.'],
    ])
    // one key per budget per month, so each is sent once
    expect(reminders.map((r) => r.key)).toEqual(['budget-near:b-Shopping:2026-12', 'budget-over:b-Groceries:2026-12'])
  })

  it('says nothing when nothing needs attention', () => {
    expect(remindersFor({ today, bills: [bill('TNB', 25)], budgets: [budget('Food', 100)] })).toEqual([])
  })
})

describe('spentPerCategory', () => {
  const kinds = kindsOf([
    { id: 'food', kind: 'normal' },
    { id: 'old', kind: undefined }, // before the kind column: normal
    { id: 'savings', kind: 'transfer' },
    { id: 'refund', kind: 'refund' },
  ])
  const t = (amount: number | string, over: Partial<ReminderSpend> = {}): ReminderSpend => ({ amount, type: 'expense', category_id: 'food', ...over })

  it('counts purchases in each category, to the sen', () => {
    const spent = spentPerCategory([t(186.4), t('23.50'), t(0.1), t(0.2), t(40, { category_id: 'old' })], kinds)
    expect(Object.fromEntries(spent)).toEqual({ food: 210.2, old: 40 })
  })

  it('leaves out money moved to your own accounts or into a goal, whatever its category', () => {
    const spent = spentPerCategory(
      [
        t(100),
        t(500, { goal_id: 'emergency' }), // saved towards a goal, but filed under Food
        t(450, { to_account_id: 'visa' }), // paying the card bill, filed under Food
        t(300, { category_id: 'savings' }), // a transfer category, even with a budget left on it
      ],
      kinds
    )
    expect(Object.fromEntries(spent)).toEqual({ food: 100 })
  })

  it('isn’t lowered by refunds or income, and ignores uncategorized spending', () => {
    const spent = spentPerCategory([t(80), t(30, { type: 'income', category_id: 'refund' }), t(30, { type: 'income' }), t(12, { category_id: null })], kinds)
    expect(Object.fromEntries(spent)).toEqual({ food: 80 })
  })

  it('a goal-linked transfer no longer sets off a “budget used up” reminder', () => {
    const spent = spentPerCategory([t(120), t(500, { goal_id: 'emergency' })], kinds)
    const reminders = remindersFor({ today: new Date(2026, 11, 19), bills: [], budgets: [{ ...budget('Food', 0), spent: spent.get('food') ?? 0 }] })
    expect(reminders).toEqual([])
  })
})
