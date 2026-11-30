import { createElement } from 'react'
import { Banknote, ChartNoAxesCombined, CreditCard, Landmark, PiggyBank, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Account, AccountType } from '../lib/types'

const ICONS: Record<AccountType, { icon: LucideIcon; color: string }> = {
  bank: { icon: Landmark, color: '#2563eb' },
  ewallet: { icon: Wallet, color: '#0891b2' },
  cash: { icon: Banknote, color: '#16a34a' },
  credit_card: { icon: CreditCard, color: '#7c3aed' },
  savings: { icon: PiggyBank, color: '#059669' },
  investment: { icon: ChartNoAxesCombined, color: '#ca8a04' },
}

// Tinted square with an icon for the kind of account
export default function AccountIcon({ account, className }: { account?: Pick<Account, 'type' | 'color'>; className?: string }) {
  const look = ICONS[account?.type ?? 'bank']
  const color = account?.color || look.color
  return (
    <span
      className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', className)}
      style={{ backgroundColor: `color-mix(in srgb, ${color} 14%, var(--card))`, color }}
      aria-hidden="true"
    >
      {createElement(look.icon, { className: 'size-[18px]' })}
    </span>
  )
}
