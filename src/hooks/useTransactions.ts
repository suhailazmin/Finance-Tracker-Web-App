import { useEffect, useState } from 'react'
import { endOfMonth, format, startOfMonth } from 'date-fns'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { fetchAll } from '../lib/fetchAll'
import { useAuth } from '../auth/AuthContext'
import { isOfflineError } from '../lib/online'
import { flushOutbox, PENDING_PREFIX, pendingAsTransaction, queueTransaction, removePending, restorePending, syncKey, updatePending, usePending } from '../lib/outbox'
import { deleteWithUndo, UNDO_MS } from '../lib/undo'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import type { Transaction, TransactionInput } from '../lib/types'
import { friendlyError } from '../lib/errors'
import { formatRM } from '../lib/format'
import { markJustAdded } from '../lib/motion'

const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

type Result = { key: string; transactions: Transaction[]; error: string }

// Transactions for one calendar month, newest first, plus add/edit/delete
export function useTransactions(month: Date) {
  // reload when the user pulls to refresh
  const refreshVersion = useRefreshVersion()
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Result>({ key: '', transactions: [], error: '' })

  const from = ymd(startOfMonth(month))
  const to = ymd(endOfMonth(month))
  const key = `${from}|${version}`

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    // every row in the month, not just the first 1,000
    fetchAll<Transaction>((first, last) =>
      supabase
        .from('transactions')
        .select('*') // every column, including account_id once accounts are set up
        .gte('date', from)
        .lte('date', to)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(first, last)
    ).then(({ data, error }) => {
      done()
      if (ignore) return
      setResult({
        key,
        error: friendlyError(error),
        // numeric columns come back as strings from PostgREST
        transactions: data.map((t) => ({ ...t, amount: Number(t.amount) })),
      })
    })
    return () => {
      ignore = true
      done()
    }
  }, [from, to, key, refreshVersion])

  const refresh = () => setVersion((v) => v + 1)

  async function add(input: TransactionInput) {
    // one id from the first attempt: if this reaches the database but the reply is lost, sending
    // it again later updates the same row instead of adding a second one (lib/outbox.ts)
    const id = crypto.randomUUID()
    const { error } = await supabase.from('transactions').insert({ ...input, import_hash: syncKey(id) })
    if (error && isOfflineError(error)) {
      // no connection: keep it on this device and send it when we're back online
      const { kept } = await queueTransaction(input, id)
      markJustAdded(input)
      toast('Saved on this device', {
        description: kept
          ? 'It will be added to Monetra when you’re back online.'
          : 'This device’s storage is full, so keep Monetra open until you’re back online.',
      })
      return undefined
    }
    if (!error) {
      markJustAdded(input) // the list lights up the new row (lib/motion.ts)
      refresh()
      toast.success(`${input.type === 'income' ? 'Income' : 'Expense'} added`, { description: `${formatRM(input.amount)} · ${input.description}` })
    }
    return friendlyError(error) || undefined
  }

  async function update(id: string, input: TransactionInput) {
    if (id.startsWith(PENDING_PREFIX)) {
      // not sent yet: change it on this device; the latest version is what gets sent
      if (!updatePending(id.slice(PENDING_PREFIX.length), input)) return 'It has just been sent. Refresh and edit it again.'
      toast.success('Changes saved on this device', { description: `${formatRM(input.amount)} · ${input.description}` })
      if (navigator.onLine) void flushOutbox()
      return undefined
    }
    const { error } = await supabase.from('transactions').update(input).eq('id', id)
    if (!error) {
      refresh()
      toast.success('Changes saved', { description: `${formatRM(input.amount)} · ${input.description}` })
    }
    return friendlyError(error) || undefined
  }

  // deletes at once; the toast offers Undo
  async function remove(id: string, detail?: string, title = 'Transaction deleted') {
    if (id.startsWith(PENDING_PREFIX)) {
      // not sent yet: drop it from the queue, and Undo puts it back
      // (an earlier send may have arrived, so it's deleted from the database too)
      const item = removePending(id.slice(PENDING_PREFIX.length))
      if (item) {
        toast(title, {
          description: detail,
          duration: UNDO_MS,
          action: {
            label: 'Undo',
            onClick: () => {
              restorePending(item)
              if (navigator.onLine) void flushOutbox()
            },
          },
        })
        if (navigator.onLine) void flushOutbox()
      }
      return undefined
    }
    const error = await deleteWithUndo('transactions', id, title, detail)
    if (!error) refresh()
    return error
  }

  // entries added offline for this month, shown with "Waiting to sync"
  const { session } = useAuth()
  const queued = usePending(session?.user.id)
    .filter((p) => p.input.date >= from && p.input.date <= to)
    .map(pendingAsTransaction)
  const transactions = queued.length
    ? [...queued, ...result.transactions].sort((a, b) => b.date.localeCompare(a.date))
    : result.transactions

  return {
    transactions,
    error: result.error,
    loading: result.key !== key,
    add,
    update,
    remove,
  }
}
