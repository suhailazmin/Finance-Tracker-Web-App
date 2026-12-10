export type TransactionType = 'income' | 'expense'

// How a category's transactions count in totals:
//   normal   — spending (expense categories) or income (income categories)
//   transfer — money moving between your own accounts (into savings, paying a credit card bill):
//              not spending and not income
//   refund   — money back on a purchase (income categories): lowers spending instead of adding income
export type CategoryKind = 'normal' | 'transfer' | 'refund'

export type Category = {
  id: string
  name: string
  type: TransactionType
  color: string | null
  kind?: CategoryKind // missing until supabase/migrations/20261201_category_kinds.sql has run: counts as normal
}

export type Transaction = {
  id: string
  date: string // yyyy-mm-dd
  description: string
  amount: number // always positive RM; type says direction
  type: TransactionType
  category_id: string | null
  source: string // manual | maybank | cimb | tng | generic | recurring, or pending (offline, not sent yet)
  created_at?: string // when it was added to Monetra
  account_id?: string | null // which of your accounts it's from (or into, for income)
  to_account_id?: string | null // set on a transfer between two of your accounts: not spending or income
  goal_id?: string | null // a savings transfer that counts towards this goal
  sync_error?: string // on this device only: why a transaction saved offline couldn't be added
}

export type TransactionInput = Omit<Transaction, 'id' | 'source' | 'created_at' | 'sync_error'>

export type AccountType = 'bank' | 'ewallet' | 'cash' | 'credit_card' | 'savings' | 'investment'

export type Account = {
  id: string
  name: string
  type: AccountType
  opening_balance: number // negative for money owed on a credit card
  opening_date: string // yyyy-MM-dd; transactions from this date count towards the balance
  color: string | null
  archived: boolean
  deleted_at?: string | null // set when deleted: hidden, but old transactions still point at it
}

export type AccountInput = Omit<Account, 'id' | 'archived' | 'deleted_at'>

export type Budget = {
  id: string
  category_id: string
  month: string // yyyy-mm-01
  limit_amount: number
}

export type SavingsGoal = {
  id: string
  name: string
  target_amount: number
  current_amount: number // full progress as shown (hand-entered + linked transfers)
  base_amount?: number // the hand-entered part, as stored
  linked_amount?: number // from transfers linked to the goal
  target_date: string | null // yyyy-mm-dd
  deleted_at?: string | null // set when deleted: hidden, but transfers still count towards it
}

export type SavingsGoalInput = Omit<SavingsGoal, 'id' | 'base_amount' | 'linked_amount' | 'deleted_at'>

export type CategoryRule = {
  id: string
  keyword: string // matched case-insensitively as whole words
  category_id: string
  priority: number // higher wins
}

export type RecurringTransaction = {
  id: string
  description: string
  amount: number
  type: TransactionType
  category_id: string | null
  day_of_month: number // 1-31; 29-31 fall back to the month's last day
  start_month: string // yyyy-MM-01, first month it applies
  last_month: string | null // yyyy-MM-01, last month added or skipped
  auto_add: boolean // false = ask first on the dashboard
  active: boolean // false = paused
  account_id?: string | null // paid from (or into) this account
  goal_id?: string | null // each one counts towards this savings goal
}

export type RecurringInput = Omit<RecurringTransaction, 'id' | 'last_month'>
