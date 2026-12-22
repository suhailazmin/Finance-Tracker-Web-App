import type { Account, Transaction } from './types'

// "Maybank → ASB" for a transfer, otherwise the account it's from. A transfer with no "from"
// account came from one that was deleted since. Shared with the desktop table.
export function accountTextFor(accounts: Account[]) {
  const accountName = (id: string | null | undefined) => (id ? accounts.find((a) => a.id === id)?.name : undefined)
  return (t: Transaction) =>
    t.to_account_id
      ? `${t.account_id ? (accountName(t.account_id) ?? 'Account') : 'Deleted account'} → ${accountName(t.to_account_id) ?? 'Account'}`
      : accountName(t.account_id)
}
