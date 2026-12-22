import { useState, type ReactNode } from 'react'
import { format, isThisYear, parseISO } from 'date-fns'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  CloudAlert,
  CloudOff,
  Ellipsis,
  Pencil,
  Repeat,
  Trash2,
} from 'lucide-react'
import CategoryIcon from './CategoryIcon'
import TransactionDetails from './TransactionDetails'
import { Highlighted } from './TransactionList'
import { accountTextFor } from '../lib/accountText'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { findRule } from '../lib/categorize'
import { formatRM } from '../lib/format'
import { isJustAdded } from '../lib/motion'
import { amountLook, kindsOf } from '../lib/totals'
import type { Account, Category, CategoryRule, SavingsGoal, Transaction } from '../lib/types'

type SortKey = 'date' | 'description' | 'amount'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }
const PAGE_SIZES = [20, 50, 100] as const

type Props = {
  transactions: Transaction[] // newest first
  categories: Category[]
  accounts?: Account[] // including deleted ones, to name what old rows used
  goals?: SavingsGoal[]
  rules: CategoryRule[]
  onEdit: (t: Transaction) => void
  onRemove: (id: string, detail?: string, title?: string) => Promise<string | undefined>
  highlight?: string // search text to mark in descriptions
  // a new search or month goes back to the first page; an edit stays where you are
  resetKey: string
  // shown in place of the rows when there are none (loading, nothing found, nothing yet)
  empty?: ReactNode
  // left of the pager: how many, and of what
  summary: ReactNode
}

// The history on a computer, after shadcn-admin's data table: sortable columns, a ⋯ menu per row,
// and pages. Phones keep the day-by-day list (TransactionList).
export default function TransactionTable({
  transactions,
  categories,
  accounts = [],
  goals = [],
  rules,
  onEdit,
  onRemove,
  highlight,
  resetKey,
  empty,
  summary,
}: Props) {
  const [sort, setSort] = useState<Sort>({ key: 'date', dir: 'desc' })
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0])
  const [page, setPage] = useState(0)
  const [detailsId, setDetailsId] = useState<string | null>(null)

  // React's "adjust state while rendering": a new search or month starts on page 1
  const [seenKey, setSeenKey] = useState(resetKey)
  if (seenKey !== resetKey) {
    setSeenKey(resetKey)
    setPage(0)
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const categoryOf = (t: Transaction) => (t.category_id ? categoryById.get(t.category_id) : undefined)
  const kinds = kindsOf(categories)
  const accountText = accountTextFor(accounts)

  // the row you just added lights up, as in the phone list
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  const arrived = transactions.filter((t) => !fresh.has(t.id) && isJustAdded(t))
  if (arrived.length) setFresh(new Set([...fresh, ...arrived.map((t) => t.id)]))

  // the query's order is newest first; other orders keep it for ties
  const sorted =
    sort.key === 'date' && sort.dir === 'desc'
      ? transactions
      : [...transactions].sort((a, b) => {
          const by =
            sort.key === 'date'
              ? a.date.localeCompare(b.date)
              : sort.key === 'amount'
                ? a.amount - b.amount
                : a.description.localeCompare(b.description, undefined, { sensitivity: 'base' })
          return sort.dir === 'asc' ? by : -by
        })
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, pageCount - 1) // after deleting the last row of the last page
  const rows = sorted.slice(current * pageSize, (current + 1) * pageSize)

  function toggleSort(key: SortKey) {
    // a new column starts in the order you'd most likely want: A–Z, or the biggest / newest first
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'description' ? 'asc' : 'desc' }))
    setPage(0)
  }

  function remove(t: Transaction) {
    const detail = `${amountLook(t, kinds).sign}${formatRM(t.amount)} · ${categoryOf(t)?.name ?? 'Uncategorized'} · ${format(parseISO(t.date), 'd MMM yyyy')}`
    return onRemove(t.id, detail, `Deleted “${t.description}”`)
  }

  const details = transactions.find((t) => t.id === detailsId) ?? null
  const merchantTerm = details ? (findRule(details.description, rules)?.keyword ?? details.description) : ''
  const merchantLabel = merchantTerm.length > 24 ? `${merchantTerm.slice(0, 23)}…` : merchantTerm

  const sortable = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key
    const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <TableHead className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => toggleSort(key)}
          className={cn('-ml-2.5 h-8 gap-1 px-2.5 font-bold', className?.includes('text-right') && '-mr-2.5 ml-auto flex')}
        >
          {label}
          <Icon className={cn('size-3.5', !active && 'text-muted-foreground/70')} aria-hidden="true" />
        </Button>
      </TableHead>
    )
  }

  return (
    <>
      <TransactionDetails
        transaction={details}
        category={details ? categoryOf(details) : undefined}
        accountText={details ? accountText(details) : undefined}
        goalName={details?.goal_id ? goals.find((g) => g.id === details.goal_id)?.name : undefined}
        merchant={{ label: `All “${merchantLabel}”`, to: `/transactions?q=${encodeURIComponent(merchantTerm)}&scope=all` }}
        onOpenChange={(open) => !open && setDetailsId(null)}
        onEdit={() => {
          if (details) onEdit(details)
          setDetailsId(null)
        }}
        onDelete={() => {
          if (details) void remove(details)
          setDetailsId(null)
        }}
      />

      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            {sortable('date', 'Date', 'w-28 pl-5')}
            {sortable('description', 'Description')}
            <TableHead className="font-bold">Category</TableHead>
            <TableHead className="font-bold">Account</TableHead>
            {sortable('amount', 'Amount', 'w-36 text-right')}
            <TableHead className="w-14 pr-5">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && empty ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="p-0 whitespace-normal">
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((t) => {
              const category = categoryOf(t)
              const look = amountLook(t, kinds)
              const day = parseISO(t.date)
              return (
                <TableRow key={t.id} className={cn(fresh.has(t.id) && 'row-new')}>
                  <TableCell className="pl-5 text-muted-foreground">
                    <time dateTime={t.date}>{format(day, isThisYear(day) ? 'd MMM' : 'd MMM yyyy')}</time>
                  </TableCell>
                  <TableCell className="max-w-0 min-w-48">
                    {/* the description opens the details, as tapping a row does on a phone */}
                    <button
                      type="button"
                      onClick={() => setDetailsId(t.id)}
                      aria-haspopup="dialog"
                      className="flex max-w-full items-center gap-1.5 rounded-md text-left font-bold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {t.source === 'recurring' && <Repeat className="size-3.5 shrink-0 text-primary" aria-label="Recurring" />}
                      <span className="truncate">
                        <Highlighted text={t.description} match={highlight} />
                      </span>
                    </button>
                    {t.source === 'pending' &&
                      (t.sync_error ? (
                        <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-destructive" title={t.sync_error}>
                          <CloudAlert className="size-3 shrink-0" aria-hidden="true" /> Couldn’t sync: edit or delete it
                        </span>
                      ) : (
                        <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-brand-orange-ink">
                          <CloudOff className="size-3 shrink-0" aria-hidden="true" /> Waiting to sync
                        </span>
                      ))}
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <CategoryIcon category={category} className="size-7 rounded-lg [&>svg]:size-3.5" />
                      {t.to_account_id ? 'Transfer' : (category?.name ?? 'Uncategorized')}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-48 truncate text-muted-foreground">{accountText(t) ?? '—'}</TableCell>
                  <TableCell className={cn('text-right font-extrabold', look.className)} title={look.label}>
                    {look.sign}
                    {formatRM(t.amount)}
                  </TableCell>
                  <TableCell className="pr-5">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${t.description}`}
                          className="text-muted-foreground data-[state=open]:bg-muted"
                        >
                          <Ellipsis />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40">
                        <DropdownMenuItem onSelect={() => onEdit(t)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => void remove(t)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>

      {/* ---------- pager, as on shadcn-admin ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm">
        <div className="text-muted-foreground">{summary}</div>
        {sorted.length > PAGE_SIZES[0] && (
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 font-semibold">
              Rows per page
              <NativeSelect
                size="sm"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(0)
                }}
              >
                {PAGE_SIZES.map((n) => (
                  <NativeSelectOption key={n} value={n}>
                    {n}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <span className="font-semibold" aria-live="polite">
              Page {current + 1} of {pageCount}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" onClick={() => setPage(0)} disabled={current === 0} aria-label="First page">
                <ChevronsLeft />
              </Button>
              <Button variant="outline" size="icon-sm" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Previous page">
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => setPage(current + 1)}
                disabled={current >= pageCount - 1}
                aria-label="Next page"
              >
                <ChevronRight />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => setPage(pageCount - 1)}
                disabled={current >= pageCount - 1}
                aria-label="Last page"
              >
                <ChevronsRight />
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
