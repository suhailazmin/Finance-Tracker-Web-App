// What to remind someone about today: bills due tomorrow, and budgets that are nearly or already
// used up. Shared by the daily reminder job (scripts/send-reminders.ts, run by GitHub Actions)
// and the tests. Node runs it directly, so it only imports ./flow.ts (with the .ts), which has no
// imports of its own.

import { flowOf, type Kinds } from './flow.ts'
import type { Transaction } from './types.ts'

export type ReminderBill = {
  id: string
  description: string
  amount: number
  type: 'income' | 'expense'
  day_of_month: number
  start_month: string // yyyy-MM-01
  last_month: string | null // yyyy-MM-01, last month added or skipped
  active: boolean
}

export type ReminderBudget = { id: string; category_id: string; limit_amount: number; categoryName: string; spent: number }

export type ReminderSpend = Pick<Transaction, 'type' | 'category_id' | 'to_account_id' | 'goal_id'> & { amount: number | string }

// What each category has spent, counted as the Budgets page counts it: money moved to your own
// accounts or into a savings goal isn't spending, whatever its category, and refunds don't lower
// any one category
export function spentPerCategory(transactions: ReminderSpend[], kinds: Kinds): Map<string, number> {
  const sen = new Map<string, number>()
  for (const t of transactions) {
    if (!t.category_id || flowOf(t, kinds) !== 'spending') continue
    sen.set(t.category_id, (sen.get(t.category_id) ?? 0) + Math.round(Number(t.amount) * 100))
  }
  return new Map([...sen].map(([id, s]) => [id, s / 100]))
}

export type Reminder = {
  key: string // unique per thing and day/month, so nobody gets the same reminder twice
  kind: 'bill' | 'budget'
  title: string
  body: string
  url: string // where tapping the notification opens
}

const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const monthStart = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Recurring payments whose date is `day` (the 31st falls on the last day of shorter months) and that
// haven't been added or skipped for that month yet
export function billsDueOn(bills: ReminderBill[], day: Date): ReminderBill[] {
  const month = monthStart(day)
  return bills.filter(
    (b) =>
      b.active &&
      b.type === 'expense' &&
      b.start_month <= month &&
      (b.last_month === null || b.last_month < month) &&
      Math.min(b.day_of_month, daysInMonth(day)) === day.getDate()
  )
}

export const NEAR_LIMIT = 0.9

export function remindersFor({ today, bills, budgets }: { today: Date; bills: ReminderBill[]; budgets: ReminderBudget[] }): Reminder[] {
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  const out: Reminder[] = []

  const due = billsDueOn(bills, tomorrow)
  if (due.length === 1) {
    const b = due[0]
    out.push({
      key: `bill:${b.id}:${ymd(tomorrow)}`,
      kind: 'bill',
      title: `${b.description} is due tomorrow`,
      body: `${rm(b.amount)}. Make sure there’s enough in your account.`,
      url: '/',
    })
  } else if (due.length > 1) {
    const total = due.reduce((sum, b) => sum + Math.round(b.amount * 100), 0) / 100
    out.push({
      key: `bills:${due.map((b) => b.id).sort().join(',')}:${ymd(tomorrow)}`,
      kind: 'bill',
      title: `${due.length} bills are due tomorrow`,
      body: `${due.map((b) => b.description).join(', ')}: ${rm(total)} in all.`,
      url: '/',
    })
  }

  const month = monthStart(today).slice(0, 7)
  for (const b of budgets) {
    if (b.limit_amount <= 0) continue
    const used = Math.round(b.spent * 100) / Math.round(b.limit_amount * 100)
    if (used > 1) {
      out.push({
        key: `budget-over:${b.id}:${month}`,
        kind: 'budget',
        title: `${b.categoryName} budget is used up`,
        body: `You’ve spent ${rm(b.spent)} of your ${rm(b.limit_amount)} limit this month.`,
        url: '/budgets',
      })
    } else if (used >= NEAR_LIMIT) {
      out.push({
        key: `budget-near:${b.id}:${month}`,
        kind: 'budget',
        title: `${b.categoryName} budget is almost used up`,
        body: `${rm(Math.max(0, b.limit_amount - b.spent))} left of ${rm(b.limit_amount)} this month.`,
        url: '/budgets',
      })
    }
  }
  return out
}
