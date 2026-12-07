// Shared bits for Monetra's animations (the CSS lives under "Motion" in index.css).
// Everything here does nothing when the device asks for reduced motion.

export const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- count-up numbers ----------

// Ease-out cubic: fast at first, settling gently on the final value
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3)

// The number to show `elapsed` ms into a count from `from` to `to` that lasts `duration` ms
export function countUpValue(from: number, to: number, elapsed: number, duration: number): number {
  if (duration <= 0 || elapsed >= duration) return to
  return from + (to - from) * easeOut(elapsed / duration)
}

// ---------- "you just added this" ----------

// The transaction list lights up the row you just added. The insert doesn't hand back an id,
// so the row is recognised by what was typed in: type, amount, date and description.
type Added = { type: string; amount: number | string; date: string; description: string }
const JUST_ADDED_MS = 6000
let added: { key: string; at: number } | null = null

const keyOf = (t: Added) => [t.type, Number(t.amount).toFixed(2), t.date, t.description.trim().toLowerCase()].join('|')

export function markJustAdded(input: Added, now = Date.now()) {
  added = { key: keyOf(input), at: now }
}

// True for the transaction added in the last few seconds
export function isJustAdded(t: Added, now = Date.now()): boolean {
  return added !== null && now - added.at < JUST_ADDED_MS && keyOf(t) === added.key
}

// for tests
export function resetMotionState() {
  added = null
}

// ---------- confetti ----------

const CONFETTI_COLORS = ['#e9a15c', '#285c45', '#6cc59a', '#f3c969', '#ddeadf', '#3d7a5c']

// A short burst of confetti falling over the page, e.g. when a savings goal is reached
export function celebrate(pieces = 70) {
  if (typeof document === 'undefined' || reducedMotion()) return
  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:100'
  for (let i = 0; i < pieces; i++) {
    const piece = document.createElement('span')
    const size = 6 + Math.random() * 6
    piece.className = 'confetti-piece'
    piece.style.cssText = [
      `left:${Math.random() * 100}%`,
      `width:${size}px`,
      `height:${size * (Math.random() < 0.5 ? 0.45 : 1)}px`,
      `background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}`,
      `border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`,
      `--dx:${(Math.random() - 0.5) * 160}px`,
      `--spin:${(Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540)}deg`,
      `--fall:${1.8 + Math.random() * 1.4}s`,
      `--delay:${Math.random() * 0.35}s`,
    ].join(';')
    layer.appendChild(piece)
  }
  document.body.appendChild(layer)
  window.setTimeout(() => layer.remove(), 3800)
}
