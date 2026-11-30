import { describe, expect, it } from 'vitest'
import { baseFor, linkedAmounts, withLinked } from './goalLinks'
import { goalPlan } from './goals'
import type { SavingsGoal } from './types'

const goal = (id: string, current_amount: number, target_amount = 24000): SavingsGoal => ({ id, name: id, target_amount, current_amount, target_date: '2027-11-01' })

describe('linkedAmounts', () => {
  it('counts money put in up and money taken out down, per goal', () => {
    const sums = linkedAmounts([
      { goal_id: 'fund', amount: 500, type: 'expense' }, // transfer into savings
      { goal_id: 'fund', amount: 500, type: 'expense' },
      { goal_id: 'fund', amount: 200, type: 'income' }, // taken back out
      { goal_id: 'laptop', amount: 150.5, type: 'expense' },
      { goal_id: null, amount: 999, type: 'expense' },
    ])
    expect(sums.get('fund')).toBe(800)
    expect(sums.get('laptop')).toBe(150.5)
    expect(sums.size).toBe(2)
  })
})

describe('withLinked', () => {
  it('shows progress as the hand-entered amount plus linked transfers', () => {
    const [fund, laptop] = withLinked([goal('fund', 9600), goal('laptop', 4200, 4500)], new Map([['fund', 800]]))
    expect(fund).toMatchObject({ current_amount: 10400, base_amount: 9600, linked_amount: 800 })
    expect(laptop).toMatchObject({ current_amount: 4200, linked_amount: 0 })
  })

  it('feeds the monthly plan, so the goal stays on track without typing the transfer in twice', () => {
    const [fund] = withLinked([goal('fund', 9600)], new Map([['fund', 2400]]))
    // RM 12,000 still to go over 11 months from 1 Dec 2026
    expect(goalPlan(fund, new Date(2026, 11, 1))).toEqual({ kind: 'monthly', perMonth: 1090.91, months: 11 })
  })
})

describe('baseFor', () => {
  it('stores only the hand-entered part when you change the total', () => {
    const [fund] = withLinked([goal('fund', 9600)], new Map([['fund', 800]]))
    expect(baseFor(fund, 11000)).toBe(10200) // so it shows 10,200 + 800 = 11,000
    expect(baseFor(goal('plain', 0), 500)).toBe(500)
  })
})
