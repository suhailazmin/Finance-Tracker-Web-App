import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import type { Category, CategoryKind, TransactionType } from '../lib/types'
import { friendlyError } from '../lib/errors'

// kind is only sent when it isn't 'normal', so adding categories keeps working before the
// kind column exists (supabase/migrations/20261201_category_kinds.sql)
export type CategoryInput = { name: string; type: TransactionType; color: string; kind?: CategoryKind }

// What deleting a category would affect. recounted: transactions that only count as a transfer or
// a refund because of this category, so once they're Uncategorized they count as plain spending or
// income (ones linked to a goal or moved between two accounts stay transfers: src/lib/flow.ts)
export type CategoryUsage = { transactions: number; budgets: number; rules: number; recounted: number }

// Postgres "unique (user_id, name)" violation -> a message people understand
function friendly(message: string, name: string) {
  return /duplicate key|unique/i.test(message) ? `You already have a category called “${name}”.` : friendlyError(message)
}

export function useCategories() {
  const [version, setVersion] = useState(0)
  const [categories, setCategories] = useState<Category[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  // reload when the user pulls to refresh
  const refreshVersion = useRefreshVersion()

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    supabase
      .from('categories')
      .select('*') // includes kind once the column exists
      .order('name')
      .then(({ data, error }) => {
        done()
        if (ignore) return
        setError(friendlyError(error))
        if (!error) setCategories((data ?? []) as Category[])
        setLoaded(true)
      })
    return () => {
      ignore = true
      done()
    }
  }, [version, refreshVersion])

  const refresh = () => setVersion((v) => v + 1)

  async function add(input: CategoryInput) {
    const { kind, ...rest } = input
    const { error } = await supabase.from('categories').insert(kind && kind !== 'normal' ? input : rest)
    if (!error) refresh()
    return error ? friendly(error.message, input.name) : undefined
  }

  // The type (income/expense) is fixed after creation: existing transactions depend on it
  async function update(id: string, input: Pick<CategoryInput, 'name' | 'color' | 'kind'>) {
    const { error } = await supabase.from('categories').update(input).eq('id', id)
    if (!error) refresh()
    return error ? friendly(error.message, input.name) : undefined
  }

  // Transactions become Uncategorized; the category's budgets and rules are deleted (see schema.sql)
  async function remove(id: string) {
    const { error } = await supabase.from('categories').delete().eq('id', id)
    if (!error) refresh()
    return friendlyError(error) || undefined
  }

  return { categories, loaded, error, add, update, remove }
}

// Counts shown in the delete confirmation
export async function categoryUsage({ id, kind }: Pick<Category, 'id' | 'kind'>): Promise<CategoryUsage> {
  const count = async (table: 'transactions' | 'budgets' | 'category_rules') => {
    const { count } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('category_id', id)
    return count ?? 0
  }
  const recount = async () => {
    if (kind !== 'transfer' && kind !== 'refund') return 0
    // only income in a refund category is a refund
    const inCategory = () => {
      const q = supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', id)
      return kind === 'refund' ? q.eq('type', 'income') : q
    }
    const unlinked = await inCategory().is('goal_id', null).is('to_account_id', null)
    if (!unlinked.error) return unlinked.count ?? 0
    // before the accounts and goal-links migrations nothing is linked, so every one changes
    return (await inCategory()).count ?? 0
  }
  const [transactions, budgets, rules, recounted] = await Promise.all([count('transactions'), count('budgets'), count('category_rules'), recount()])
  return { transactions, budgets, rules, recounted }
}
