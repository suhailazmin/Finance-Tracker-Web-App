import type { Category, CategoryKind, Transaction } from './types.ts'

// How each transaction counts: the one rule every total in Monetra uses (src/lib/totals.ts builds
// on it), and the daily reminder job too. Type imports only, so Node can run it directly for
// scripts/send-reminders.ts: keep it that way.

export type Flow = 'income' | 'spending' | 'transfer-out' | 'transfer-in' | 'refund'

export type Kinds = Map<string, CategoryKind>

export const kindsOf = (categories: Pick<Category, 'id' | 'kind'>[]): Kinds => new Map(categories.map((c) => [c.id, c.kind ?? 'normal']))

export function flowOf(t: Pick<Transaction, 'type' | 'category_id' | 'to_account_id' | 'goal_id'>, kinds: Kinds): Flow {
  // money moved from one of your accounts to another
  if (t.to_account_id) return 'transfer-out'
  // money put into (or taken out of) a savings goal, whatever its category says now: a goal's
  // progress counts it as saved, so it mustn't count as spending or income too
  if (t.goal_id) return t.type === 'income' ? 'transfer-in' : 'transfer-out'
  const kind = (t.category_id && kinds.get(t.category_id)) || 'normal'
  if (kind === 'transfer') return t.type === 'income' ? 'transfer-in' : 'transfer-out'
  if (kind === 'refund' && t.type === 'income') return 'refund'
  return t.type === 'income' ? 'income' : 'spending'
}
