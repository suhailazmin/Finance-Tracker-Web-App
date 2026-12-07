import { format, parseISO } from 'date-fns'
import { chartColors } from '../lib/chartTheme'
import { formatRM } from '../lib/format'
import { goalPlan } from '../lib/goals'
import type { SavingsGoal } from '../lib/types'

// Progress bar plus a one-line plan, shared by the Goals page and the dashboard
export default function GoalProgress({ goal }: { goal: SavingsGoal }) {
  const share = goal.target_amount > 0 ? goal.current_amount / goal.target_amount : 0
  const fromTransfers = goal.linked_amount ?? 0
  const plan = goalPlan(goal)

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">{formatRM(goal.current_amount)}</span> of{' '}
          {formatRM(goal.target_amount)}
        </span>
        <span className="tabular-nums text-muted-foreground">{Math.floor(share * 100)}%</span>
      </div>
      <div className="mt-1.5 h-2.5 rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${chartColors.savings} 15%, transparent)` }}>
        <div
          className="bar-fill h-full rounded-full"
          style={{ width: `${Math.min(share, 1) * 100}%`, backgroundColor: chartColors.savings }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{planText(plan, goal)}</p>
      {fromTransfers !== 0 && (
        <p className="mt-0.5 text-xs text-muted-foreground">Includes {formatRM(fromTransfers)} from linked transfers, kept up to date automatically</p>
      )}
    </div>
  )
}

function planText(plan: ReturnType<typeof goalPlan>, goal: SavingsGoal) {
  const remaining = formatRM(Math.max(0, goal.target_amount - goal.current_amount))
  const by = goal.target_date ? format(parseISO(goal.target_date), 'MMM yyyy') : ''
  switch (plan.kind) {
    case 'reached':
      return '🎉 Goal reached!'
    case 'no-date':
      return `${remaining} to go`
    case 'overdue':
      return `${remaining} to go · target date (${by}) has passed`
    case 'monthly':
      return `Save ${formatRM(plan.perMonth)}/month for ${plan.months} month${plan.months === 1 ? '' : 's'} to reach it by ${by}`
  }
}
