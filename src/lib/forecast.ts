import { format, getDaysInMonth, isSameMonth, startOfMonth } from 'date-fns'
import { monthKey } from './recurring'
import type { RecurringTransaction, Transaction } from './types'
import { sumRM, toSen } from './money'

// Month-end spending forecast:
//   spent so far (after refunds)
// + expenses already added for a later date this month (counted once, as they are)
// + everyday spending rate × days left   (rate excludes recurring bills, so rent isn't "every day",
//                                         and refunds, so money back once isn't repeated daily,
//                                         and anything dated after today, which hasn't happened yet)
// + recurring expenses not yet added this month
// Only meaningful for the current month.

export type Forecast = {
  spent: number // everything recorded for the month, including expenses dated after today
  spentToDate: number // what's been spent up to and including today
  scheduled: number // expenses added for a later date this month: counted once, not in the daily rate
  scheduledItems: { description: string; amount: number; date: string }[] // which ones, biggest first
  everydaySpent: number // spent up to today on everyday things (not recurring bills, before refunds)
  recurringSpent: number // recurring bills already added this month, up to today
  refunds: number // money back this month, taken off once (from forTotals: negative expenses)
  everydayRate: number // RM per day, excluding recurring bills
  everydayRest: number // expected everyday spending for the rest of the month
  upcomingRecurring: number // recurring expenses still to come this month
  upcoming: { description: string; amount: number }[] // which ones, biggest first
  projected: number
  daysElapsed: number
  daysLeft: number
  early: boolean // under a week of data: treat as a rough estimate
  // one big everyday purchase pulls the daily rate up; the forecast without it, for comparison
  oneOff: { description: string; amount: number; projectedWithout: number } | null
}

// A single everyday expense counts as a "big one-off" when it's at least a quarter of everyday
// spending so far, at least 3× the average of the other purchases, and makes the forecast at
// least RM 50 higher
const ONE_OFF_SHARE = 0.25
const ONE_OFF_VS_OTHERS = 3
const ONE_OFF_MIN_EFFECT = 50

const EARLY_DAYS = 7

export function forecastMonth(
  transactions: Transaction[], // this month's transactions
  recurring: RecurringTransaction[],
  today: Date,
  categoryId?: string // forecast one category (for budgets)
): Forecast {
  const inScope = (catId: string | null) => categoryId === undefined || catId === categoryId
  const expenses = transactions.filter((t) => t.type === 'expense' && inScope(t.category_id))
  const spent = sumRM(expenses.map((t) => t.amount))
  // dated after today: already known, but not spending that has happened, so not part of the pace
  const todayKey = format(today, 'yyyy-MM-dd')
  const later = expenses.filter((t) => t.date > todayKey && t.amount > 0)
  const toDate = expenses.filter((t) => t.date <= todayKey)
  const spentToDate = sumRM(toDate.map((t) => t.amount))
  const scheduled = sumRM(later.map((t) => t.amount))
  const scheduledItems = later
    .map((t) => ({ description: t.description, amount: t.amount, date: t.date }))
    .sort((a, b) => b.amount - a.amount)
  // refunds arrive as negative expenses: they lower what's spent, once
  const refunds = -sumRM(expenses.filter((t) => t.amount < 0).map((t) => t.amount))
  const everyday = toDate.filter((t) => t.source !== 'recurring' && t.amount > 0)
  const everydaySpent = sumRM(everyday.map((t) => t.amount))
  const recurringSpent = sumRM(toDate.filter((t) => t.source === 'recurring' && t.amount > 0).map((t) => t.amount))

  const daysElapsed = today.getDate()
  const daysLeft = getDaysInMonth(today) - daysElapsed
  const everydayRate = everydaySpent / daysElapsed
  const everydayRest = everydayRate * daysLeft

  // recurring expenses that apply this month but haven't been added (or skipped) yet
  const thisMonth = monthKey(today)
  const upcoming = recurring
    .filter(
      (r) =>
        r.active &&
        r.type === 'expense' &&
        inScope(r.category_id) &&
        r.start_month <= thisMonth &&
        (r.last_month === null || r.last_month < thisMonth)
    )
    .map((r) => ({ description: r.description, amount: r.amount }))
    .sort((a, b) => b.amount - a.amount)
  const upcomingRecurring = sumRM(upcoming.map((r) => r.amount))
  const projected = spent + everydayRest + upcomingRecurring

  // the biggest everyday purchase, if it alone is pushing the forecast up noticeably
  let oneOff: Forecast['oneOff'] = null
  const biggest = everyday.reduce<Transaction | null>((max, t) => (!max || t.amount > max.amount ? t : max), null)
  const othersAverage = biggest && everyday.length > 1 ? (everydaySpent - biggest.amount) / (everyday.length - 1) : 0
  if (
    biggest &&
    everyday.length > 1 &&
    biggest.amount >= everydaySpent * ONE_OFF_SHARE &&
    biggest.amount >= othersAverage * ONE_OFF_VS_OTHERS
  ) {
    const effect = (biggest.amount / daysElapsed) * daysLeft
    if (effect >= ONE_OFF_MIN_EFFECT) {
      oneOff = { description: biggest.description, amount: biggest.amount, projectedWithout: projected - effect }
    }
  }

  return {
    spent,
    spentToDate,
    scheduled,
    scheduledItems,
    everydaySpent,
    recurringSpent,
    refunds,
    everydayRate,
    everydayRest,
    upcomingRecurring,
    upcoming,
    projected,
    daysElapsed,
    daysLeft,
    early: daysElapsed < EARLY_DAYS,
    oneOff,
  }
}

export const isCurrentMonth = (month: Date, today = new Date()) => isSameMonth(startOfMonth(month), today)

export type BudgetOutlook = 'over' | 'heading-over' | 'on-track'

// "over" = already past the limit; "heading-over" = will pass it at this pace
export function budgetOutlook(spent: number, projected: number, limit: number): BudgetOutlook {
  if (toSen(spent) > toSen(limit)) return 'over'
  if (toSen(projected) > toSen(limit)) return 'heading-over'
  return 'on-track'
}
