import { useEffect, useState } from 'react'
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { supabase } from '../lib/supabase'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import { addRM } from '../lib/money'
import { friendlyError } from '../lib/errors'
import { flowOf, type Kinds } from '../lib/totals'
import type { CategoryKind, TransactionType } from '../lib/types'

export type MonthTotal = {
  month: string // yyyy-MM
  income: number
  expenses: number
}

type Result = { key: string; totals: MonthTotal[]; error: string }
type Row = { date: string; amount: number | string; type: TransactionType; category_id: string | null; to_account_id?: string | null; categories: { kind?: CategoryKind } | null }

// Income and expense totals for the `count` months ending with `month` (oldest first)
export function useMonthlyTotals(month: Date, count = 6) {
  // reload when the user pulls to refresh
  const refreshVersion = useRefreshVersion()
  const [result, setResult] = useState<Result>({ key: '', totals: [], error: '' })

  const from = format(startOfMonth(addMonths(month, -(count - 1))), 'yyyy-MM-dd')
  const to = format(endOfMonth(month), 'yyyy-MM-dd')
  const key = `${from}|${to}`

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    supabase
      .from('transactions')
      // with each row's category, so transfers and refunds count the same as everywhere else;
      // categories(*) rather than (kind) so this still works before the kind column exists
      .select('*, categories(*)')
      .gte('date', from)
      .lte('date', to)
      .then(({ data, error }) => {
        done()
        if (ignore) return
        const totals: MonthTotal[] = Array.from({ length: count }, (_, i) => ({
          month: format(addMonths(parseISO(from), i), 'yyyy-MM'),
          income: 0,
          expenses: 0,
        }))
        const byMonth = new Map(totals.map((t) => [t.month, t]))
        for (const row of (data ?? []) as unknown as Row[]) {
          const bucket = byMonth.get(String(row.date).slice(0, 7))
          if (!bucket) continue
          const kinds: Kinds = new Map(row.category_id ? [[row.category_id, row.categories?.kind ?? 'normal']] : [])
          const flow = flowOf(row, kinds)
          const amount = Number(row.amount)
          if (flow === 'income') bucket.income = addRM(bucket.income, amount)
          else if (flow === 'spending') bucket.expenses = addRM(bucket.expenses, amount)
          else if (flow === 'refund') bucket.expenses = addRM(bucket.expenses, -amount)
          // transfers in and out count as neither
        }
        setResult({ key, totals, error: friendlyError(error) })
      })
    return () => {
      ignore = true
      done()
    }
  }, [from, to, key, count, refreshVersion])

  return { totals: result.totals, error: result.error, loading: result.key !== key }
}
