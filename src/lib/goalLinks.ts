import { addRM, sumRM } from './money'
import type { SavingsGoal, Transaction } from './types'

// A goal's progress = what you entered by hand (stored on the goal) + the transfers linked to it.
// Money put in (an outgoing transfer) counts up; money taken back out (incoming) counts down.

type Linked = Pick<Transaction, 'goal_id' | 'amount' | 'type'>

export function linkedAmounts(rows: Linked[]): Map<string, number> {
  const sums = new Map<string, number>()
  for (const r of rows) {
    if (!r.goal_id) continue
    const signed = r.type === 'income' ? -Number(r.amount) : Number(r.amount)
    sums.set(r.goal_id, addRM(sums.get(r.goal_id) ?? 0, signed))
  }
  return sums
}

// Goals as the app shows them: current_amount is the full progress; base_amount is the part
// typed in by hand (what the database stores) and linked_amount comes from transfers
export function withLinked(goals: SavingsGoal[], linked: Map<string, number>): SavingsGoal[] {
  return goals.map((g) => {
    const fromTransfers = linked.get(g.id) ?? 0
    return { ...g, base_amount: g.current_amount, linked_amount: fromTransfers, current_amount: sumRM([g.current_amount, fromTransfers]) }
  })
}

// The hand-entered part to store so the goal shows `total`
export const baseFor = (goal: Pick<SavingsGoal, 'linked_amount'>, total: number) => sumRM([total, -(goal.linked_amount ?? 0)])
