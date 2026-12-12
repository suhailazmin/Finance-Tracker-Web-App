import { budgetStatus, statusStyle } from '../lib/budget'
import { chartColors } from '../lib/chartTheme'
import { formatRM } from '../lib/format'
import { sumRM } from '../lib/money'

type Props = {
  spent: number
  limit: number
  // 0–1: how far through the month we are; draws a "today" marker
  pace?: number
  // month-end forecast (month in progress only): past the limit, the status says "Heading over"
  projected?: number
}

export default function BudgetMeter({ spent, limit, pace, projected }: Props) {
  const status = budgetStatus(spent, limit, projected)
  const style = statusStyle[status]
  const used = limit > 0 ? spent / limit : 0
  const left = sumRM([limit, -spent])
  // spending is orange everywhere in Monetra; the bar only turns red once it goes over.
  // Status is also shown by the icon and label underneath.
  const fill = status === 'over' ? style.color : chartColors.expenses

  return (
    <div>
      <div
        className="relative h-2.5 rounded-full"
        style={{ backgroundColor: `color-mix(in srgb, ${fill} 18%, transparent)` }}
        title={`${Math.round(used * 100)}% used`}
      >
        <div
          className="bar-fill h-full rounded-full"
          style={{ width: `${Math.min(used, 1) * 100}%`, backgroundColor: fill }}
        />
        {pace !== undefined && pace > 0 && pace < 1 && (
          <div
            className="absolute -top-1 h-4.5 w-0.5 rounded bg-foreground/60"
            style={{ left: `${pace * 100}%` }}
            title="Today"
          />
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span
            className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white"
            style={{ backgroundColor: style.color }}
            aria-hidden="true"
          >
            {style.icon}
          </span>
          {style.label}
        </span>
        <span className="tabular-nums">
          {left >= 0 ? `${formatRM(left)} left` : `${formatRM(-left)} over`}
        </span>
      </div>
    </div>
  )
}
