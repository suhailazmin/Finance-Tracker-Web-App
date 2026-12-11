import { useEffect, useState } from 'react'
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { supabase } from '../lib/supabase'
import { fetchAll } from '../lib/fetchAll'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import { friendlyError } from '../lib/errors'
import { monthlyTotalsOf, totalsThroughDay, type Kinds } from '../lib/totals'
import type { CategoryKind, TransactionType } from '../lib/types'

export type MonthTotal = {
  month: string // yyyy-MM
  income: number
  expenses: number
}

type Result = { key: string; totals: MonthTotal[]; previousThroughDay: MonthTotal | null; error: string }
type Row = { date: string; amount: number | string; type: TransactionType; category_id: string | null; to_account_id?: string | null; categories: { kind?: CategoryKind } | null }

// Income and expense totals for the `count` months ending with `month` (oldest first). With
// `throughDay`, also the month before `month` counted only up to that day (previousThroughDay), to
// compare a month that's still going with the same days last month.
export function useMonthlyTotals(month: Date, count = 6, throughDay?: number) {
  // reload when the user pulls to refresh
  const refreshVersion = useRefreshVersion()
  const [result, setResult] = useState<Result>({ key: '', totals: [], previousThroughDay: null, error: '' })

  const from = format(startOfMonth(addMonths(month, -(count - 1))), 'yyyy-MM-dd')
  const to = format(endOfMonth(month), 'yyyy-MM-dd')
  const key = `${from}|${to}|${throughDay ?? ''}`

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    // every row in the months, not just the first 1,000
    fetchAll<Row>((first, last) =>
      supabase
        .from('transactions')
        // with each row's category, so transfers and refunds count the same as everywhere else;
        // categories(*) rather than (kind) so this still works before the kind column exists
        .select('*, categories(*)')
        .gte('date', from)
        .lte('date', to)
        .order('id')
        .range(first, last)
    ).then(({ data, error }) => {
      done()
      if (ignore) return
      const rows = data.map((r) => ({ ...r, amount: Number(r.amount) }))
      // each row brings its category's kind, so transfers and refunds count as on the dashboard
      const kinds: Kinds = new Map(rows.filter((r) => r.category_id).map((r) => [r.category_id!, r.categories?.kind ?? 'normal']))
      const months = Array.from({ length: count }, (_, i) => format(addMonths(parseISO(from), i), 'yyyy-MM'))
      const previous = months.at(-2)
      setResult({
        key,
        totals: monthlyTotalsOf(rows, kinds, months),
        previousThroughDay: throughDay && previous ? totalsThroughDay(rows, kinds, previous, throughDay) : null,
        error: friendlyError(error),
      })
    })
    return () => {
      ignore = true
      done()
    }
  }, [from, to, key, count, throughDay, refreshVersion])

  return { totals: result.totals, previousThroughDay: result.previousThroughDay, error: result.error, loading: result.key !== key }
}
