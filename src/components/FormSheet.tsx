import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

type Props = {
  // the address hash that opens it, without the # (e.g. 'add'): links to /accounts#add open it
  id: string
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  // the field to start typing in (a CSS selector inside the panel)
  focus?: string
  children: ReactNode
}

// On a computer, a page's form slides in from the right (after shadcn-admin), so the list beside it
// gets the full width. Phones show the form in the page instead (usePhoneForm).
export default function FormSheet({ id, open, onClose, title, description, focus = 'input:not([type=hidden]), select', children }: Props) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        id={id}
        className="w-full gap-0 overflow-y-auto sm:max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).querySelector<HTMLElement>(focus)?.focus()
        }}
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="pr-6 text-lg font-bold">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="px-6 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
