import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, Circle, Rocket, X } from 'lucide-react'
import SectionCard from './SectionCard'
import { Button } from '@/components/ui/button'
import { beginLoad, useRefreshVersion } from '../lib/refresh'
import { supabase } from '../lib/supabase'

const HIDDEN_KEY = 'monetra:getting-started-hidden'
// it's for new accounts: once there's this much history, it stops showing
const ESTABLISHED = 30

type Counts = { transactions: number; recurring: number; budgets: number; goals: number }

// How many of each thing exist; head-only counts, so nothing but the numbers is downloaded
function useSetupCounts() {
  const refreshVersion = useRefreshVersion()
  const [counts, setCounts] = useState<Counts | null>(null)
  useEffect(() => {
    let ignore = false
    const done = beginLoad()
    const count = (table: string) =>
      supabase
        .from(table)
        .select('id', { count: 'exact', head: true })
        .then(({ count, error }) => (error ? 0 : (count ?? 0))) // a missing table (recurring before its migration) counts as none
    Promise.all([count('transactions'), count('recurring_transactions'), count('budgets'), count('savings_goals')]).then(
      ([transactions, recurring, budgets, goals]) => {
        done()
        if (!ignore) setCounts({ transactions, recurring, budgets, goals })
      }
    )
    return () => {
      ignore = true
      done()
    }
  }, [refreshVersion])
  return counts
}

const installed = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

// First steps for a new account, each ticking itself off when done. Until there's enough data,
// it tells people what to do next instead of showing empty charts.
export default function GettingStarted() {
  const counts = useSetupCounts()
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1'
    } catch {
      return false
    }
  })
  if (hidden || !counts) return null

  const steps = [
    {
      done: counts.transactions > 0,
      title: 'Add your first transaction',
      why: 'Type one in with the + button, or import a bank statement to add a month at once.',
      action: counts.transactions > 0 ? null : { label: 'Add a transaction', to: '/transactions#add', alt: { label: 'Import a statement', to: '/import' } },
    },
    {
      done: counts.recurring > 0,
      title: 'Set up your salary and regular bills',
      why: 'Monetra adds them every month for you, and the forecast knows what’s still to come.',
      action: { label: 'Add recurring items', to: '/recurring' },
    },
    {
      done: counts.budgets > 0,
      title: 'Set a budget',
      why: 'Pick a category you tend to overspend on, like food. You’ll get a warning before you go over.',
      action: { label: 'Set a budget', to: '/budgets' },
    },
    {
      done: counts.goals > 0,
      title: 'Start a savings goal',
      why: 'An emergency fund of 3–6 months of spending is a good first one.',
      action: { label: 'Create a goal', to: '/goals' },
    },
    {
      done: installed(),
      optional: true, // can't always be detected (desktop browsers), so it doesn't hold the list open
      title: 'Add Monetra to your Home Screen (optional)',
      why: 'It opens like an app and works without signal. In your browser’s menu, choose “Add to Home Screen” or “Install”.',
      action: null,
    },
  ]
  const core = steps.filter((s) => !('optional' in s))
  const doneCount = core.filter((s) => s.done).length
  if (doneCount === core.length || counts.transactions >= ESTABLISHED) return null

  function hide() {
    setHidden(true)
    try {
      localStorage.setItem(HIDDEN_KEY, '1')
    } catch {
      // storage blocked: hidden for this visit only
    }
  }

  const next = core.find((s) => !s.done)
  return (
    <SectionCard
      title="Get started with Monetra"
      description={`${doneCount} of ${core.length} done. A few minutes now makes the forecast and priorities useful.`}
      icon={Rocket}
      tone="orange"
      actions={
        <Button variant="ghost" size="icon" onClick={hide} aria-label="Hide getting started" title="Hide" className="text-muted-foreground">
          <X />
        </Button>
      }
    >
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${doneCount} of ${core.length} steps done`}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / core.length) * 100}%` }} />
      </div>
      <ol className="space-y-3">
        {steps.map((s) => {
          const Icon = s.done ? CircleCheck : Circle
          const isNext = s === next
          return (
            <li key={s.title} className="flex items-start gap-3">
              <Icon className={s.done ? 'mt-0.5 size-5 shrink-0 text-primary' : 'mt-0.5 size-5 shrink-0 text-muted-foreground'} aria-hidden="true" />
              <div className="min-w-0 text-sm">
                <p className={s.done ? 'font-semibold text-muted-foreground line-through' : 'font-bold'}>
                  <span className="sr-only">{s.done ? 'Done: ' : 'To do: '}</span>
                  {s.title}
                </p>
                {!s.done && <p className="text-muted-foreground">{s.why}</p>}
                {!s.done && s.action && (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant={isNext ? 'default' : 'outline'}>
                      <Link to={s.action.to}>{s.action.label}</Link>
                    </Button>
                    {'alt' in s.action && s.action.alt && (
                      <Button asChild size="sm" variant="outline">
                        <Link to={s.action.alt.to}>{s.action.alt.label}</Link>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </SectionCard>
  )
}
