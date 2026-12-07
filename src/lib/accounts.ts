import { addRM, sumRM } from './money'
import type { Account, AccountType, Transaction } from './types'

// Account balances and net worth, worked out from each account's opening balance and the
// transactions tagged with it. No network here, so it can be tested.

export const ACCOUNT_TYPES: { value: AccountType; label: string; hint: string }[] = [
  { value: 'bank', label: 'Bank account', hint: 'Current or savings account you spend from' },
  { value: 'ewallet', label: 'E-wallet', hint: 'Touch ’n Go, GrabPay, ShopeePay, Boost' },
  { value: 'cash', label: 'Cash', hint: 'Money in your wallet' },
  { value: 'credit_card', label: 'Credit card', hint: 'Shows what you owe' },
  { value: 'savings', label: 'Savings', hint: 'Fixed deposit, ASB, Tabung Haji' },
  { value: 'investment', label: 'Investment', hint: 'Unit trusts, shares, robo-advisers' },
]

export const accountTypeLabel = (t: AccountType) => ACCOUNT_TYPES.find((x) => x.value === t)?.label ?? 'Account'

// What a credit card's balance means: a negative balance is money owed
export const isDebt = (a: Pick<Account, 'type'>) => a.type === 'credit_card'

type Movement = Pick<Transaction, 'type' | 'amount' | 'date' | 'account_id' | 'to_account_id'>

// Balance of every account: opening balance, plus money in, minus money out, counting only
// transactions on or after the account's opening date. A transfer moves money from account_id to
// to_account_id, whatever its type.
export function balancesOf(accounts: Pick<Account, 'id' | 'opening_balance' | 'opening_date'>[], movements: Movement[]): Map<string, number> {
  const balances = new Map(accounts.map((a) => [a.id, Number(a.opening_balance)]))
  const openedOn = new Map(accounts.map((a) => [a.id, a.opening_date]))
  const add = (id: string | null | undefined, amount: number, date: string) => {
    if (!id || !balances.has(id) || date < (openedOn.get(id) ?? '')) return
    balances.set(id, addRM(balances.get(id) ?? 0, amount))
  }
  for (const m of movements) {
    const amount = Number(m.amount)
    if (m.to_account_id) {
      add(m.account_id, -amount, m.date)
      add(m.to_account_id, amount, m.date)
    } else {
      add(m.account_id, m.type === 'income' ? amount : -amount, m.date)
    }
  }
  return balances
}

// The "As of" date for the account form. A balance typed in is what the bank app shows today,
// so changing it moves the date to today: otherwise every transaction since the old date would
// be counted on top of a balance that already includes them. A date the user picks always wins,
// and putting the balance back as it was restores the old date.
export function balanceDate(
  initial: Pick<Account, 'opening_balance' | 'opening_date'> | undefined,
  balance: number,
  picked: string | null,
  today: string,
): string {
  if (picked) return picked
  if (!initial) return today
  const sen = (n: number) => Math.round(Number(n) * 100)
  return sen(balance) === sen(initial.opening_balance) ? initial.opening_date : today
}

export type NetWorth ={ assets: number; owed: number; netWorth: number }

// Everything you have minus everything you owe (archived accounts left out)
export function netWorthOf(accounts: Pick<Account, 'id' | 'archived'>[], balances: Map<string, number>): NetWorth {
  const live = accounts.filter((a) => !a.archived).map((a) => balances.get(a.id) ?? 0)
  const assets = sumRM(live.filter((b) => b > 0))
  const owed = sumRM(live.filter((b) => b < 0).map((b) => -b))
  return { assets, owed, netWorth: sumRM([assets, -owed]) }
}
