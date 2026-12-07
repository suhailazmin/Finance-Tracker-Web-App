import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { formatRM } from '../lib/format'
import { countUpValue, reducedMotion } from '../lib/motion'
import { useAmountsHidden } from '../lib/privacy'

type Props = {
  value: number
  // how to show the number; ringgit by default
  format?: (n: number) => string
  duration?: number
  className?: string
}

// A number that counts up to its value when it first appears, and glides to the new value
// when it changes. Screen readers get only the final value.
export default function CountUp({ value, format = formatRM, duration = 900, className }: Props) {
  const hidden = useAmountsHidden() // "RM ••••" has nothing to count
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0))
  const current = useRef(shown)

  // no counting when amounts are hidden or motion is reduced: show the value as it is
  const still = hidden || reducedMotion()

  useEffect(() => {
    const from = current.current
    if (from === value) return
    let frame = 0
    if (still) {
      // keep the counter in step, so un-hiding doesn't count up from an old number
      current.current = value
      frame = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(frame)
    }
    const start = performance.now()
    const tick = (now: number) => {
      const next = countUpValue(from, value, now - start, duration)
      current.current = next
      setShown(next)
      if (next !== value) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration, still])

  return (
    <span className={cn('tabular-nums', className)}>
      <span aria-hidden="true">{format(still ? value : shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}
