import { Link } from 'react-router-dom'
import { Landmark } from 'lucide-react'
import AccountIcon from './AccountIcon'
import SectionCard from './SectionCard'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAccounts } from '../hooks/useAccounts'
import { isDebt } from '../lib/accounts'
import { formatRM } from '../lib/format'

// Dashboard card: what's in each account and your net worth (only once you've added accounts)
export default function AccountsSummary({ className }: { className?: string }) {
  const { active, balances, loaded, missingTable } = useAccounts()
  if (!loaded || missingTable || active.length === 0) return null

  return (
    <SectionCard
      title={
        <>
          Your accounts
        </>
      }
      description="What’s in each one, from what you’ve recorded"
      icon={Landmark}
      className={className}
      actions={
        <Button asChild variant="ghost" size="sm" className="font-bold text-primary hover:text-primary">
          <Link to="/accounts">Manage</Link>
        </Button>
      }
    >
      {/* columns follow the card's own width: it sits beside the priorities on desktop, full width otherwise */}
      <div className="@container">
        <ul className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
          {active.map((a) => {
            const balance = balances.get(a.id) ?? 0
            return (
              <li key={a.id} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2">
                <AccountIcon account={a} className="size-9" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.name}</span>
                <span className={cn('text-sm font-extrabold whitespace-nowrap', balance < 0 && !isDebt(a) && 'text-destructive')}>
                  {isDebt(a) && balance < 0 ? `${formatRM(-balance)} owed` : `${balance < 0 ? '−' : ''}${formatRM(Math.abs(balance))}`}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </SectionCard>
  )
}
