import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fetchAll } from '../lib/fetchAll'
import { hideWithUndo, named } from '../lib/undo'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import type { SavingsGoal, SavingsGoalInput, Transaction } from '../lib/types'
import { baseFor, linkedAmounts, withLinked } from '../lib/goalLinks'
import { friendlyError } from '../lib/errors'

export function useSavingsGoals() {
  // reload when the user pulls to refresh
  const refreshVersion = useRefreshVersion()
  const [version, setVersion] = useState(0)
  // goals: not deleted. withDeleted: deleted ones too, named "… (deleted)", for old transactions.
  const [all, setAll] = useState<SavingsGoal[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    ;(async () => {
      // '*' so it works before and after the soft-delete migration adds deleted_at
      const { data, error } = await supabase.from('savings_goals').select('*').order('name')
      // transfers linked to a goal; before the goal-links migration there are none (the column is missing)
      // (every one, not just the first 1,000)
      const links = await fetchAll<Pick<Transaction, 'goal_id' | 'amount' | 'type'>>((first, last) =>
        supabase.from('transactions').select('goal_id, amount, type').not('goal_id', 'is', null).order('id').range(first, last)
      )
      done()
      if (ignore) return
      setError(friendlyError(error))
      // numeric columns come back as strings from PostgREST
      const stored = ((data ?? []) as SavingsGoal[]).map((g) => ({
        ...g,
        target_amount: Number(g.target_amount),
        current_amount: Number(g.current_amount),
      }))
      setAll(withLinked(stored, linkedAmounts(links.data)))
      setLoaded(true)
    })()
    return () => {
      ignore = true
      done()
    }
  }, [version, refreshVersion])

  const refresh = () => setVersion((v) => v + 1)
  const goals = useMemo(() => all.filter((g) => !g.deleted_at), [all])
  const withDeleted = useMemo(() => named(all), [all])

  async function add(input: SavingsGoalInput) {
    const { error } = await supabase.from('savings_goals').insert(input)
    if (!error) refresh()
    return friendlyError(error) || undefined
  }

  // the progress you type is the full amount; only the hand-entered part is stored
  async function update(id: string, input: Partial<SavingsGoalInput>) {
    const goal = goals.find((g) => g.id === id)
    const stored = input.current_amount !== undefined && goal ? { ...input, current_amount: baseFor(goal, input.current_amount) } : input
    const { error } = await supabase.from('savings_goals').update(stored).eq('id', id)
    if (!error) refresh()
    return friendlyError(error) || undefined
  }

  // hidden at once, not removed: linked transfers keep pointing at it, so Undo brings its progress back
  async function remove(id: string, detail?: string) {
    const error = await hideWithUndo('savings_goals', id, 'Goal deleted', detail)
    if (!error) refresh()
    return error
  }

  // Positive amount adds savings, negative withdraws; never below RM 0
  async function contribute(goal: SavingsGoal, amount: number) {
    const next = Math.max(0, Math.round((goal.current_amount + amount) * 100) / 100)
    return update(goal.id, { current_amount: next })
  }

  return { goals, withDeleted, loaded, error, add, update, remove, contribute }
}
