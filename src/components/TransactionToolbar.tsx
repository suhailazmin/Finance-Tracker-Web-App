import { useState, type ReactNode } from 'react'
import { endOfMonth, format } from 'date-fns'
import { CalendarDays, Check, CirclePlus, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import type { Category, TransactionType } from '../lib/types'

export type Scope = 'month' | 'all' | 'dates'

type Props = {
  q: string
  category: string
  type: '' | TransactionType
  scope: Scope
  from: string
  to: string
  month: Date
  categories: Category[]
  searching: boolean
  // writes to the address, like the phone filters: { q: 'grab' }, { category: '' } to clear
  setFilter: (patch: Record<string, string>) => void
  onReset: () => void
}

// The filters above the desktop table, after shadcn-admin's data-table toolbar: a search box and
// dashed buttons that open a list, each showing what's picked
export default function TransactionToolbar({ q, category, type, scope, from, to, month, categories, searching, setFilter, onReset }: Props) {
  const monthRange = { from: format(month, 'yyyy-MM-dd'), to: format(endOfMonth(month), 'yyyy-MM-dd') }
  const categoryName = category === 'none' ? 'Uncategorized' : categories.find((c) => c.id === category)?.name
  const scopeText =
    scope === 'month'
      ? format(month, 'MMM yyyy')
      : scope === 'all'
        ? 'All months'
        : from && to
          ? `${format(new Date(`${from}T00:00`), 'd MMM')} – ${format(new Date(`${to}T00:00`), 'd MMM yyyy')}`
          : from
            ? `Since ${format(new Date(`${from}T00:00`), 'd MMM yyyy')}`
            : to
              ? `Up to ${format(new Date(`${to}T00:00`), 'd MMM yyyy')}`
              : 'Any date'

  return (
    <div role="toolbar" aria-label="Filter transactions" className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setFilter({ q: e.target.value })}
          placeholder="Merchant or amount, e.g. Grab"
          aria-label="Search transactions"
          className="h-8 w-64 pl-8 xl:w-80"
        />
      </div>

      <Facet title="Category" picked={categoryName} searchable>
        {(close) => (
          <>
            <CommandGroup>
              <FacetItem selected={category === 'none'} onSelect={() => (setFilter({ category: category === 'none' ? '' : 'none' }), close())}>
                Uncategorized
              </FacetItem>
            </CommandGroup>
            {(['expense', 'income'] as const).map((t) => (
              <CommandGroup key={t} heading={t === 'expense' ? 'Expenses' : 'Income'}>
                {categories
                  .filter((c) => c.type === t)
                  .map((c) => (
                    <FacetItem
                      key={c.id}
                      selected={category === c.id}
                      onSelect={() => (setFilter({ category: category === c.id ? '' : c.id }), close())}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c.color ?? '#7b8a82' }} aria-hidden="true" />
                      {c.name}
                    </FacetItem>
                  ))}
              </CommandGroup>
            ))}
            {category && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={() => (setFilter({ category: '' }), close())} className="justify-center">
                    Any category
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </>
        )}
      </Facet>

      <Facet title="Type" picked={type === 'expense' ? 'Expenses' : type === 'income' ? 'Income' : undefined}>
        {(close) => (
          <CommandGroup>
            {(['expense', 'income'] as const).map((t) => (
              <FacetItem key={t} selected={type === t} onSelect={() => (setFilter({ type: type === t ? '' : t }), close())}>
                {t === 'expense' ? 'Expenses' : 'Income'}
              </FacetItem>
            ))}
          </CommandGroup>
        )}
      </Facet>

      {/* which dates: the month being looked at (the default), all of them, or a range */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 border-dashed font-semibold">
            <CalendarDays /> Dates
            <Separator orientation="vertical" className="mx-0.5 h-4!" />
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-xs font-bold text-primary">{scopeText}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-1.5">
          <div role="radiogroup" aria-label="Which dates to show" className="grid gap-0.5">
            {(
              [
                ['month', format(month, 'MMMM yyyy')],
                ['all', 'All months'],
                ['dates', 'Choose dates'],
              ] as const
            ).map(([s, label]) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                onClick={() =>
                  setFilter({
                    scope: s,
                    month: s === 'month' ? format(month, 'yyyy-MM') : '',
                    // start a new range on the month being looked at
                    from: s === 'dates' ? from || monthRange.from : '',
                    to: s === 'dates' ? to || monthRange.to : '',
                  })
                }
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Check className={cn('size-4', scope !== s && 'invisible')} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {scope === 'dates' && (
            <div className="mt-1.5 grid grid-cols-2 gap-2 border-t px-2 pt-2.5 pb-1">
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">
                From
                <Input type="date" value={from} max={to || undefined} onChange={(e) => setFilter({ from: e.target.value })} className="h-8" />
              </label>
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">
                To
                <Input type="date" value={to} min={from || undefined} onChange={(e) => setFilter({ to: e.target.value })} className="h-8" />
              </label>
            </div>
          )}
        </PopoverContent>
      </Popover>

      {searching && (
        <Button variant="ghost" size="sm" onClick={onReset} className="h-8 font-semibold">
          Reset <X />
        </Button>
      )}
    </div>
  )
}

// A dashed "+ Category" button; once something is picked it shows it, like shadcn-admin's faceted filter
function Facet({
  title,
  picked,
  searchable,
  children,
}: {
  title: string
  picked?: string
  searchable?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 border-dashed font-semibold">
          <CirclePlus /> {title}
          {picked && (
            <>
              <Separator orientation="vertical" className="mx-0.5 h-4!" />
              <span className="max-w-40 truncate rounded-md bg-secondary px-1.5 py-0.5 text-xs font-bold text-primary">{picked}</span>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        <Command>
          {searchable && <CommandInput placeholder={title} aria-label={`Find a ${title.toLowerCase()}`} />}
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            {children(() => setOpen(false))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function FacetItem({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <CommandItem onSelect={onSelect} data-checked={selected || undefined}>
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-primary',
          selected ? 'bg-primary text-primary-foreground' : 'opacity-50 [&_svg]:invisible'
        )}
        aria-hidden="true"
      >
        <Check className="size-3" />
      </span>
      {children}
    </CommandItem>
  )
}
