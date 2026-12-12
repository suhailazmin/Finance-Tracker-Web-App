import type { ReactNode } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  icon: ReactNode
  title: ReactNode
  description: ReactNode
  children: ReactNode
}

// Everything about one row: a bottom sheet on phones, a centred dialog on larger screens.
// Used for a transaction's details and a recurring item's.
export default function DetailsSheet({ open, onOpenChange, icon, title, description, children }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/25 duration-150 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 max-h-[90svh] overflow-y-auto rounded-t-3xl bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground ring-1 ring-foreground/10 outline-none',
            'duration-200 data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom',
            'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6 sm:data-open:zoom-in-95 sm:data-open:slide-in-from-bottom-0'
          )}
        >
          {/* grab handle, phones only */}
          <div className="mx-auto -mt-1 mb-4 h-1.5 w-10 rounded-full bg-muted sm:hidden" aria-hidden="true" />
          <div className="flex items-start gap-3">
            {icon}
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-base font-bold wrap-break-word">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-muted-foreground">{description}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className="-mt-1 -mr-2 text-muted-foreground">
                <X />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

// The facts, as label/value rows
export function DetailList({ children }: { children: ReactNode }) {
  return <dl className="mt-4 divide-y divide-border/70 rounded-xl bg-muted/50 px-4 text-sm">{children}</dl>
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}
