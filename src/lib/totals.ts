import { sumRM } from './money'
import type { Category, CategoryKind, Transaction } from './types'

// One place that decides how a transaction counts, so every total in the app agrees:
// transfers between your own accounts aren't spending or income, and refunds lower spending
// instead of looking like extra income.

export type Flow = 'income' | 'spending' | 'transfer-out' | 'transfer-in' | 'refund'

export type Kinds = Map<string, CategoryKind>

export const kindsOf = (categories: Pick<Category, 'id' | 'kind'>[]): Kinds => new Map(categories.map((c) => [c.id, c.kind ?? 'normal']))

export function flowOf(t: Pick<Transaction, 'type' | 'category_id' | 'to_account_id'>, kinds: Kinds): Flow {
  // money moved from one of your accounts to another
  if (t.to_account_id) return 'transfer-out'
  const kind = (t.category_id && kinds.get(t.category_id)) || 'normal'
  if (kind === 'transfer') return t.type === 'income' ? 'transfer-in' : 'transfer-out'
  if (kind === 'refund' && t.type === 'income') return 'refund'
  return t.type === 'income' ? 'income' : 'spending'
}

export type Totals = {
  income: number // real income: not transfers in, not refunds
  spending: number // purchases and bills, before refunds
  refunds: number
  expenses: number // spending minus refunds: what the month actually cost
  surplus: number // income minus expenses
  transfersOut: number // moved to savings, card bills paid, other own accounts
  transfersIn: number
}

export function totalsOf(transactions: Pick<Transaction, 'type' | 'category_id' | 'amount' | 'to_account_id'>[], kinds: Kinds): Totals {
  const by: Record<Flow, number[]> = { income: [], spending: [], 'transfer-out': [], 'transfer-in': [], refund: [] }
  for (const t of transactions) by[flowOf(t, kinds)].push(t.amount)
  const income = sumRM(by.income)
  const spending = sumRM(by.spending)
  const refunds = sumRM(by.refund)
  const expenses = sumRM([spending, -refunds])
  return {
    income,
    spending,
    refunds,
    expenses,
    surplus: sumRM([income, -expenses]),
    transfersOut: sumRM(by['transfer-out']),
    transfersIn: sumRM(by['transfer-in']),
  }
}

// The transactions as the spending maths should see them: transfers left out, and each refund
// turned into a negative, uncategorized expense so sums of expenses come out net of refunds.
// Lists still show the originals; this is for totals, charts, budgets and the forecast.
export function forTotals<T extends Pick<Transaction, 'type' | 'category_id' | 'amount' | 'to_account_id'>>(transactions: T[], kinds: Kinds): T[] {
  const out: T[] = []
  for (const t of transactions) {
    const flow = flowOf(t, kinds)
    if (flow === 'transfer-in' || flow === 'transfer-out') continue
    out.push(flow === 'refund' ? { ...t, type: 'expense', amount: -t.amount, category_id: null } : t)
  }
  return out
}

// A short badge for categories that don't count as plain spending or income
export const kindLabel = (kind: CategoryKind | undefined) => (kind === 'transfer' ? 'Transfer' : kind === 'refund' ? 'Refund' : null)

// How to show a transaction's amount: + for income and refunds, − for spending, ⇄ for transfers
// (in a neutral colour, since they're neither)
export function amountLook(t: Pick<Transaction, 'type' | 'category_id' | 'to_account_id'>, kinds: Kinds) {
  const flow = flowOf(t, kinds)
  switch (flow) {
    case 'income':
      return { flow, sign: '+', className: 'text-primary', label: 'Income' }
    case 'refund':
      return { flow, sign: '+', className: 'text-primary', label: 'Refund (lowers your spending)' }
    case 'transfer-in':
      return { flow, sign: '⇄ ', className: 'text-muted-foreground', label: 'Transfer in (not counted as income)' }
    case 'transfer-out':
      return { flow, sign: '⇄ ', className: 'text-muted-foreground', label: 'Transfer out (not counted as spending)' }
    default:
      return { flow, sign: '−', className: 'text-foreground', label: 'Expense' }
  }
}
