import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { balancesOf, netWorthOf } from '../lib/accounts'
import { friendlyError } from '../lib/errors'
import { formatRM } from '../lib/format'
import { beginLoad, refreshAll, useRefreshVersion } from '../lib/refresh'
import { hideWithUndo, named } from '../lib/undo'
import type { Account, AccountInput, Transaction } from '../lib/types'

// The accounts table is added by supabase/migrations/20261202_accounts.sql
export const isMissingAccounts = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === '42P01' || error.code === 'PGRST205' || /\baccounts\b|account_id/.test(error.message ?? ''))

type Movement = Pick<Transaction, 'type' | 'amount' | 'date' | 'account_id' | 'to_account_id'>

// accounts: not deleted (archived ones included). withDeleted: deleted ones too, named "Maybank (deleted)",
// for showing which account an old transaction used.
type State = { accounts: Account[]; withDeleted: Account[]; balances: Map<string, number>; loaded: boolean; missingTable: boolean; error: string }

// Your accounts with their current balances, and net worth
export function useAccounts() {
  const refreshVersion = useRefreshVersion()
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<State>({ accounts: [], withDeleted: [], balances: new Map(), loaded: false, missingTable: false, error: '' })

  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    ;(async () => {
      const { data, error } = await supabase.from('accounts').select('*').order('name')
      if (error) {
        done()
        if (!ignore) setState({ accounts: [], withDeleted: [], balances: new Map(), loaded: true, missingTable: isMissingAccounts(error), error: isMissingAccounts(error) ? '' : friendlyError(error) })
        return
      }
      const all = ((data ?? []) as Account[]).map((a) => ({ ...a, opening_balance: Number(a.opening_balance) }))
      // deleted accounts are only kept for naming old transactions; they have no balance
      const accounts = all.filter((a) => !a.deleted_at)
      // every transaction that touches an account, in pages of 1,000
      const movements: Movement[] = []
      let moveError = ''
      if (accounts.length) {
        for (let from = 0; ; from += 1000) {
          const page = await supabase
            .from('transactions')
            .select('type, amount, date, account_id, to_account_id')
            .or('account_id.not.is.null,to_account_id.not.is.null')
            .range(from, from + 999)
          if (page.error) {
            moveError = friendlyError(page.error)
            break
          }
          movements.push(...((page.data ?? []) as Movement[]))
          if (!page.data || page.data.length < 1000) break
        }
      }
      done()
      if (!ignore) setState({ accounts, withDeleted: named(all), balances: balancesOf(accounts, movements), loaded: true, missingTable: false, error: moveError })
    })()
    return () => {
      ignore = true
      done()
    }
  }, [version, refreshVersion])

  const changed = async () => {
    setVersion((v) => v + 1)
    await refreshAll() // transaction lists show account names
  }
  const run = async (p: PromiseLike<{ error: { message: string; code?: string } | null }>) => {
    const { error } = await p
    if (error) return friendlyError(error)
    await changed()
    return undefined
  }

  return {
    ...state,
    active: state.accounts.filter((a) => !a.archived),
    ...netWorthOf(state.accounts, state.balances),
    add: (input: AccountInput) => run(supabase.from('accounts').insert(input)),
    update: (id: string, input: Partial<AccountInput> & { archived?: boolean }) => run(supabase.from('accounts').update(input).eq('id', id)),
    // hidden, not removed: its transactions keep pointing at it, so Undo brings its balance back
    remove: async (account: Account) => {
      const error = await hideWithUndo('accounts', account.id, `Deleted “${account.name}”`, 'Its transactions are kept')
      if (!error) await changed()
      return error
    },
    // one transaction from one account to another: not spending or income
    transfer: async (input: { from: string; to: string; amount: number; date: string; description: string; goalId?: string }) => {
      const { error } = await supabase.from('transactions').insert({
        date: input.date,
        description: input.description,
        amount: input.amount,
        type: 'expense',
        category_id: null,
        account_id: input.from,
        to_account_id: input.to,
        ...(input.goalId ? { goal_id: input.goalId } : {}),
      })
      if (error) return friendlyError(error)
      toast.success('Transfer added', { description: `${formatRM(input.amount)} · ${input.description}` })
      await changed()
      return undefined
    },
  }
}
