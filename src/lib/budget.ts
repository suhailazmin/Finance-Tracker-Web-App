import { endOfMonth, getDate, getDaysInMonth, isAfter, isSameMonth } from 'date-fns'
import { addRM, toSen } from './money'
import type { Transaction } from './types'

export type BudgetStatus = 'good' | 'warning' | 'heading' | 'over'

// Above 100% used is over. Otherwise, when the month-end forecast passes the limit it's heading
// over (the same rule as the Dashboard's priorities, budgetOutlook in forecast.ts); 75–100% used is
// close to the limit, and anything less is on track. projected is only known for the month in
// progress. Compared in sen, so spending exactly the limit is never "over".
export function budgetStatus(spent: number, limit: number, projected?: number): BudgetStatus {
  const limitSen = toSen(limit)
  const used = limitSen > 0 ? toSen(spent) / limitSen : 0
  if (used > 1) return 'over'
  if (projected !== undefined && toSen(projected) > limitSen) return 'heading'
  if (used >= 0.75) return 'warning'
  return 'good'
}

// Status colours are reserved for status and always shown with an icon + label
export const statusStyle: Record<BudgetStatus, { color: string; icon: string; label: string }> = {
  good: { color: '#0ca30c', icon: '✓', label: 'On track' },
  warning: { color: '#fab219', icon: '!', label: 'Close to limit' },
  heading: { color: '#fab219', icon: '!', label: 'Heading over' },
  over: { color: '#d03b3b', icon: '✕', label: 'Over budget' },
}

// Total spent per category id. Only expenses count: income and uncategorized
// transactions never use up a budget.
export function spentByCategory(transactions: Transaction[]): Map<string, number> {
  const spent = new Map<string, number>()
  for (const t of transactions) {
    if (t.type === 'expense' && t.category_id) {
      spent.set(t.category_id, addRM(spent.get(t.category_id) ?? 0, t.amount))
    }
  }
  return spent
}

// How far through the month we are (0–1), for the "today" marker on budget bars.
// Past months are complete; future months haven't started.
export function monthProgress(month: Date, today = new Date()): number {
  if (isSameMonth(month, today)) return getDate(today) / getDaysInMonth(month)
  return isAfter(today, endOfMonth(month)) ? 1 : 0
}
