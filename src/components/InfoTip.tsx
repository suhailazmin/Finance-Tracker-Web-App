import { Popover } from 'radix-ui'
import { CircleHelp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GLOSSARY, type GlossaryTerm } from '../lib/glossary'

// A small "?" that explains a term in plain words. Tap or click to open; works the same on
// phones (no hover needed) and with a keyboard.
export default function InfoTip({ term, className }: { term: GlossaryTerm; className?: string }) {
  const { title, text } = GLOSSARY[term]
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        aria-label={`What does “${title}” mean?`}
        className={cn(
          'relative inline-flex size-6 shrink-0 items-center justify-center rounded-full align-middle after:absolute after:-inset-2 text-current opacity-70 transition-opacity outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50',
          className
        )}
        // inside clickable cards, don't also follow the card's link
        onClick={(e) => e.stopPropagation()}
      >
        <CircleHelp className="size-3.5" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-w-72 rounded-xl bg-popover p-3 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          <p className="font-bold">{title}</p>
          <p className="mt-1 text-muted-foreground">{text}</p>
          <Popover.Arrow className="fill-popover" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
