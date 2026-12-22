import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronRight, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import InfoTip from './InfoTip'
import type { GlossaryTerm } from '../lib/glossary'
import { Card } from '@/components/ui/card'

export type Delta = {
  // "+RM 300.00 vs October", shown beside the badge
  text: string
  direction: 'up' | 'down' | 'flat'
  // percent change for the badge; null when last month was zero
  pct?: number | null
  // whether this change is good news (more income, less spending)
  good?: boolean
}

type Props = {
  label: string
  // text, or e.g. a <CountUp> that counts up to the amount
  value: ReactNode
  icon: LucideIcon
  // colour of the matching chart series; the icon chip carries it so the value stays in text ink
  keyColor?: string
  delta?: Delta
  detail?: string
  // makes the whole tile a link, e.g. to the page with the details
  to?: string
  // a "?" next to the label that explains it (not for linked tiles: a button can't sit inside a link)
  info?: GlossaryTerm
  className?: string
}

export default function StatTile({ label, value, icon: Icon, keyColor, delta, detail, to, className, info }: Props) {
  // a chip reading 0.0% says no more than the sentence beside it ("Same as 1–11 Nov"), so leave it out
  const rounded = delta?.pct != null ? Math.abs(delta.pct).toFixed(1) : null
  const pct = rounded === '0.0' ? null : rounded
  const Arrow = delta?.direction === 'up' ? ArrowUp : delta?.direction === 'down' ? ArrowDown : Minus
  const tone =
    !delta || delta.direction === 'flat' || delta.good === undefined
      ? 'bg-muted text-muted-foreground'
      : delta.good
        ? 'bg-secondary text-primary'
        : 'bg-destructive/10 text-destructive'

  // laid out like shadcn-admin's figure cards: the label with its icon on the right, then the
  // figure and how it compares
  const tile = (
    <Card
      size="sm"
      className={cn(
        'h-full gap-2 px-4 py-4 sm:gap-2.5 sm:px-5',
        to &&
          'transition-[background-color,translate,box-shadow] duration-200 group-hover:bg-muted/40 group-hover:shadow-md motion-safe:group-hover:-translate-y-0.5',
        !to && className
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-0.5 pt-1 text-sm leading-tight font-semibold text-muted-foreground">
          {label}
          {info && !to && <InfoTip term={info} className="-my-1 ml-0.5" />}
          {to && <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
        </p>
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          style={keyColor ? { backgroundColor: `color-mix(in srgb, ${keyColor} 16%, var(--card))`, color: keyColor } : undefined}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <div>
        <p className="text-xl font-extrabold tracking-tight whitespace-nowrap sm:text-2xl">{value}</p>
        {delta && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            {pct ? (
              <>
                <span className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-bold', tone)}>
                  <Arrow className="size-3" aria-hidden="true" />
                  {pct}%
                </span>
                {delta.text}
              </>
            ) : (
              // no percentage (or one that rounds to 0.0%): keep the arrow glued to the start of the text
              <span>
                {delta.direction !== 'flat' && <Arrow className="mr-0.5 inline size-3 align-[-2px]" aria-hidden="true" />}
                {delta.text}
              </span>
            )}
          </p>
        )}
        {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
      </div>
    </Card>
  )
  return to ? (
    <Link to={to} className={cn('group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50', className)}>
      {tile}
    </Link>
  ) : (
    tile
  )
}
