import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { endOfMonth, format, isSameMonth, parseISO, startOfMonth } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, Download, Plus, Search, SearchX, Upload, Wallet, X, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import EmptyState from '../components/EmptyState'
import { ErrorAlert } from '../components/Feedback'
import MonthPicker from '../components/MonthPicker'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import SegmentedControl from '../components/SegmentedControl'
import TransactionForm from '../components/TransactionForm'
import { usePhoneForm } from '../hooks/usePhoneForm'
import TransactionList from '../components/TransactionList'
import TransactionTable from '../components/TransactionTable'
import TransactionToolbar, { type Scope } from '../components/TransactionToolbar'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { choicesFor } from '../lib/undo'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select'
import { useCategories } from '../hooks/useCategories'
import { useAccounts } from '../hooks/useAccounts'
import { useSavingsGoals } from '../hooks/useSavingsGoals'
import { useCategoryRules } from '../hooks/useCategoryRules'
import { SEARCH_LIMIT, useTransactionSearch } from '../hooks/useTransactionSearch'
import { useTransactions } from '../hooks/useTransactions'
import { chartColors } from '../lib/chartTheme'
import { formatRM, surplusLabel } from '../lib/format'
import type { Transaction, TransactionInput, TransactionType } from '../lib/types'
import { kindsOf, totalsOf } from '../lib/totals'
import { friendlyError } from '../lib/errors'
import { amountFromQuery } from '../lib/search'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const shortDate = (d: string) => format(parseISO(d), 'd MMM yyyy')
// for export file names; only called when Export is pressed
const todayStamp = () => format(new Date(), 'yyyy-MM-dd')

export default function Transactions() {
  // Filters live in the address (?q=grab&category=…&type=…&scope=all&month=2026-11, or
  // scope=dates&from=2026-11-01&to=2026-11-15),
  // so the dashboard can link straight to "Shopping in November" and Back works
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const type = (params.get('type') ?? '') as '' | TransactionType
  // typing or filtering searches every month unless a month was chosen (or linked) explicitly
  const scopeParam = params.get('scope')
  const scope: Scope =
    scopeParam === 'all' || scopeParam === 'month' || scopeParam === 'dates' ? scopeParam : q.trim() || category || type ? 'all' : 'month'
  const fromParam = params.get('from') ?? ''
  const toParam = params.get('to') ?? ''

  const [month, setMonthState] = useState(() => {
    const m = params.get('month')
    const d = m ? parseISO(`${m}-01`) : new Date()
    return startOfMonth(isNaN(d.getTime()) ? new Date() : d)
  })

  // Quick successive changes (clear the search, then pick a category) must build on each other,
  // even before React re-renders, so keep the newest filters in a ref
  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  }, [params])
  function setFilter(patch: Record<string, string>) {
    const next = new URLSearchParams(latest.current)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    latest.current = next
    setParams(next, { replace: true })
  }

  function setMonth(m: Date) {
    setMonthState(m)
    if (params.has('month')) setFilter({ month: format(m, 'yyyy-MM') })
  }

  const searching = Boolean(q.trim() || category || type || scope !== 'month')

  const { categories } = useCategories()
  const { accounts, withDeleted: accountNames } = useAccounts()
  const { goals, withDeleted: goalNames } = useSavingsGoals()
  const activeAccounts = accounts.filter((a) => !a.archived)
  const { rules } = useCategoryRules()
  const monthView = useTransactions(month)
  // the dates searched: this month, a chosen range (either end can be left open), or everything
  const monthRange = { from: format(month, 'yyyy-MM-dd'), to: format(endOfMonth(month), 'yyyy-MM-dd') }
  const range =
    scope === 'month'
      ? monthRange
      : scope === 'dates'
        ? { from: DATE.test(fromParam) ? fromParam : undefined, to: DATE.test(toParam) ? toParam : undefined }
        : {}
  const backwards = Boolean(range.from && range.to && range.from > range.to)
  const rangeText =
    scope === 'month'
      ? `in ${format(month, 'MMMM yyyy')}`
      : scope === 'dates'
        ? range.from && range.to
          ? `from ${shortDate(range.from)} to ${shortDate(range.to)}`
          : range.from
            ? `since ${shortDate(range.from)}`
            : range.to
              ? `up to ${shortDate(range.to)}`
              : 'in any month'
        : 'in all months'
  const search = useTransactionSearch({ q, category, type, ...range }, searching)
  const amountSearch = amountFromQuery(q)
  const view = searching ? search : monthView
  const { transactions, loading, error } = view

  // transfers aren't income or spending; refunds lower spending (src/lib/totals.ts)
  const { income, expenses, surplus } = totalsOf(transactions, kindsOf(categories))
  const partial = searching && search.count > transactions.length

  async function handleAdd(input: TransactionInput) {
    const message = await monthView.add(input)
    // jump to the month of the new transaction so it is visible
    const added = parseISO(input.date)
    if (!message && !isSameMonth(added, month)) setMonth(startOfMonth(added))
    return message
  }

  // On phones the history comes first and the form opens when asked for: the "+" button (and every
  // "Add a transaction" link) goes to #add. Computers always show the form beside the history.
  // The address says whether it's open, so Back closes it too.
  const { open: adding, show: openAdd, hide: closeAdd } = usePhoneForm('#add', 'input[data-money]')
  // On a computer the history is a full-width table (after shadcn-admin) and the form slides in
  // from the right: #add opens it for adding (so every "Add a transaction" link still works), a
  // row's Edit opens it for that row
  const wide = !useIsMobile()
  const [editing, setEditing] = useState<Transaction | null>(null)

  const monthName = format(month, 'MMMM yyyy')

  const [exporting, setExporting] = useState(false)
  async function exportView() {
    setExporting(true)
    try {
      // the CSV code (and papaparse) only downloads when someone exports
      const { exportTransactions, transactionsFilename } = await import('../lib/exportCsv')
      const result = await exportTransactions(
        searching ? { q, category, type, ...range } : monthRange,
        categories,
        transactionsFilename(searching ? `search-${todayStamp()}` : format(month, 'yyyy-MM'))
      )
      if (result.saved) toast.success('Exported', { description: `${result.filename} · ${result.rows} transaction${result.rows === 1 ? '' : 's'}` })
    } catch (e) {
      toast.error('Couldn’t export', { description: friendlyError((e as Error).message) })
    } finally {
      setExporting(false)
    }
  }
  const clearFilters = () => setFilter({ q: '', category: '', type: '', scope: '', month: '', from: '', to: '' })
  const categoryName = category === 'none' ? 'Uncategorized' : (categories.find((c) => c.id === category)?.name ?? (category ? 'that category' : ''))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Everything you earned and spent"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline">
              <Link to="/import">
                <Upload /> Import statement
              </Link>
            </Button>
            <MonthPicker month={month} onChange={setMonth} />
            {wide && (
              <Button onClick={openAdd}>
                <Plus /> Add transaction
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Stat label="Income" value={formatRM(income)} icon={ArrowDownLeft} color={chartColors.income} />
        <Stat label="Expenses" value={formatRM(expenses)} icon={ArrowUpRight} color={chartColors.expenses} />
        <Stat
          label={surplusLabel(surplus, { monthly: !searching })}
          shortLabel={surplusLabel(surplus, { monthly: false })}
          value={formatRM(Math.abs(surplus))}
          icon={Wallet}
        />
      </div>
      {searching && (
        <p className="-mt-3 text-xs text-muted-foreground">
          Totals for the {partial ? `first ${transactions.length} of ${search.count}` : search.count} matching transaction
          {search.count === 1 ? '' : 's'}.
        </p>
      )}

      {wide ? (
        <div className="space-y-3">
          <TransactionToolbar
            q={q}
            category={category}
            type={type}
            scope={scope}
            from={fromParam}
            to={toParam}
            month={month}
            categories={categories}
            searching={searching}
            setFilter={setFilter}
            onReset={clearFilters}
          />
          {backwards && <p className="text-xs text-destructive">The From date is after the To date, so nothing can match. Swap them.</p>}
          {amountSearch && (
            <p className="text-xs text-muted-foreground">
              Showing transactions of exactly {formatRM(amountSearch.amount)}, and descriptions containing “{amountSearch.text}”.
            </p>
          )}

          <Card className="gap-0 py-0">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
              <div>
                <h2 className="text-base font-bold">{searching ? 'Results' : 'History'}</h2>
                <p className="text-sm text-muted-foreground">
                  {searching ? (loading ? 'Searching…' : `${search.count} found ${rangeText}`) : monthName}
                </p>
              </div>
              {/* saves exactly what's listed: this month, or every search match (not just the first 300 shown) */}
              <Button
                variant="outline"
                size="sm"
                disabled={exporting || transactions.length === 0}
                onClick={exportView}
                title="Download what's listed as a CSV file"
              >
                <Download /> {exporting ? 'Preparing…' : 'Export'}
              </Button>
            </div>
            {error && <ErrorAlert message={error} className="m-5 w-auto" />}
            <TransactionTable
              transactions={transactions}
              categories={categories}
              accounts={accountNames}
              goals={goalNames}
              rules={rules}
              onEdit={setEditing}
              onRemove={view.remove}
              highlight={searching ? q : undefined}
              resetKey={`${params.toString()}|${format(month, 'yyyy-MM')}`}
              summary={
                partial
                  ? `Showing the newest ${SEARCH_LIMIT} of ${search.count}. Add a filter to narrow it down.`
                  : `${transactions.length} transaction${transactions.length === 1 ? '' : 's'}`
              }
              empty={
                error ? null : loading ? (
                  <p className="p-5 text-sm text-muted-foreground">Loading…</p>
                ) : searching ? (
                  <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                    <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="font-bold">No matching transactions</p>
                    <p className="text-sm text-muted-foreground">
                      {[q.trim() && `“${q.trim()}”`, categoryName, type && (type === 'income' ? 'income' : 'expenses')].filter(Boolean).join(' · ')}{' '}
                      {rangeText}. Try fewer filters{scope !== 'all' ? ' or All months' : ''}.
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    title="No transactions yet"
                    action={
                      <Button onClick={openAdd}>
                        <Plus /> Add a transaction
                      </Button>
                    }
                  >
                    Nothing recorded in {monthName}.
                  </EmptyState>
                )
              }
            />
          </Card>

          {/* adding (#add) or editing a row, in a panel from the right */}
          <Sheet
            open={adding || editing !== null}
            onOpenChange={(open) => {
              if (open) return
              if (adding) closeAdd()
              setEditing(null)
            }}
          >
            <SheetContent
              id="add"
              className="w-full gap-0 overflow-y-auto sm:max-w-md"
              onOpenAutoFocus={(e) => {
                e.preventDefault()
                ;(e.currentTarget as HTMLElement).querySelector<HTMLElement>('input[data-money]')?.focus()
              }}
            >
              <SheetHeader className="px-6 pt-6">
                <SheetTitle className="text-lg font-bold">{editing ? 'Edit transaction' : 'Add transaction'}</SheetTitle>
                <SheetDescription>{editing ? editing.description : 'Categories are picked automatically'}</SheetDescription>
              </SheetHeader>
              <div className="px-6 pb-6">
                {editing ? (
                  <TransactionForm
                    key={editing.id}
                    categories={categories}
                    accounts={choicesFor(accountNames, editing.account_id)}
                    goals={choicesFor(goalNames, editing.goal_id)}
                    rules={rules}
                    initial={editing}
                    onSubmit={async (input) => {
                      const message = await view.update(editing.id, input)
                      if (!message) setEditing(null)
                      return message
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <TransactionForm
                    categories={categories}
                    accounts={activeAccounts}
                    goals={goals}
                    rules={rules}
                    onSubmit={async (input) => {
                      const message = await handleAdd(input)
                      if (!message) closeAdd()
                      return message
                    }}
                  />
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div id="add" className={cn('scroll-mt-24 lg:sticky lg:top-24', !adding && 'hidden lg:block')}>
            <SectionCard
              title="Add transaction"
              description="Categories are picked automatically"
              icon={Plus}
              actions={
                <Button variant="ghost" size="sm" className="lg:hidden" onClick={closeAdd}>
                  <X /> Close
                </Button>
              }
            >
              <TransactionForm categories={categories} accounts={activeAccounts} goals={goals} rules={rules} onSubmit={handleAdd} />
            </SectionCard>
          </div>

          <Card className="gap-0 py-0">
            {/* ---------- search and filters ---------- */}
            <div className="space-y-3 border-b px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">{searching ? 'Results' : 'History'}</h2>
                  <p className="text-sm text-muted-foreground">
                    {searching ? (loading ? 'Searching…' : `${search.count} found ${rangeText}`) : monthName}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {/* saves exactly what's listed: this month, or every search match (not just the first 300 shown) */}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={exporting || transactions.length === 0}
                    onClick={exportView}
                    title="Download what's listed as a CSV file"
                  >
                    <Download /> {exporting ? 'Preparing…' : 'Export'}
                  </Button>
                  {searching ? (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      <X /> Clear
                    </Button>
                  ) : (
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-primary">
                      {transactions.length} item{transactions.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="search"
                  value={q}
                  onChange={(e) => setFilter({ q: e.target.value })}
                  placeholder="Merchant or amount, e.g. Grab"
                  aria-label="Search transactions"
                  className="pl-8"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <NativeSelect
                  size="sm"
                  className="w-full"
                  value={category}
                  onChange={(e) => setFilter({ category: e.target.value })}
                  aria-label="Filter by category"
                >
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  <NativeSelectOption value="none">Uncategorized</NativeSelectOption>
                  {(['expense', 'income'] as const).map((t) => (
                    <NativeSelectOptGroup key={t} label={t === 'expense' ? 'Expenses' : 'Income'}>
                      {categories
                        .filter((c) => c.type === t)
                        .map((c) => (
                          <NativeSelectOption key={c.id} value={c.id}>
                            {c.name}
                          </NativeSelectOption>
                        ))}
                    </NativeSelectOptGroup>
                  ))}
                </NativeSelect>
                <NativeSelect
                  size="sm"
                  className="w-full"
                  value={type}
                  onChange={(e) => setFilter({ type: e.target.value })}
                  aria-label="Filter by type"
                >
                  <NativeSelectOption value="">All types</NativeSelectOption>
                  <NativeSelectOption value="expense">Expenses only</NativeSelectOption>
                  <NativeSelectOption value="income">Income only</NativeSelectOption>
                </NativeSelect>
              </div>

              <SegmentedControl
                label="Which dates to show"
                className="text-xs"
                value={scope}
                onChange={(s: Scope) =>
                  setFilter({
                    scope: s,
                    month: s === 'month' ? format(month, 'yyyy-MM') : '',
                    // start a new range on the month being looked at
                    from: s === 'dates' ? fromParam || monthRange.from : '',
                    to: s === 'dates' ? toParam || monthRange.to : '',
                  })
                }
                options={[
                  { value: 'month', label: format(month, 'MMM yyyy') },
                  { value: 'all', label: 'All months' },
                  { value: 'dates', label: 'Dates' },
                ]}
              />
              {scope === 'dates' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-xs font-semibold text-muted-foreground">
                    From
                    <Input
                      type="date"
                      value={fromParam}
                      max={toParam || undefined}
                      onChange={(e) => setFilter({ from: e.target.value })}
                      className="h-8"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-muted-foreground">
                    To
                    <Input
                      type="date"
                      value={toParam}
                      min={fromParam || undefined}
                      onChange={(e) => setFilter({ to: e.target.value })}
                      className="h-8"
                    />
                  </label>
                  {backwards && (
                    <p className="col-span-2 text-xs text-destructive">The From date is after the To date, so nothing can match. Swap them.</p>
                  )}
                </div>
              )}
              {amountSearch && (
                <p className="text-xs text-muted-foreground">
                  Showing transactions of exactly {formatRM(amountSearch.amount)}, and descriptions containing “{amountSearch.text}”.
                </p>
              )}
            </div>

            {error && <ErrorAlert message={error} className="m-5 w-auto" />}
            {!error && loading && transactions.length === 0 && <p className="p-5 text-sm text-muted-foreground">Loading…</p>}
            {!error &&
              !loading &&
              transactions.length === 0 &&
              (searching ? (
                <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                  <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="font-bold">No matching transactions</p>
                  <p className="text-sm text-muted-foreground">
                    {[q.trim() && `“${q.trim()}”`, categoryName, type && (type === 'income' ? 'income' : 'expenses')].filter(Boolean).join(' · ')}{' '}
                    {rangeText}. Try fewer filters
                    {scope !== 'all' ? ' or All months' : ''}.
                  </p>
                </div>
              ) : (
                <EmptyState
                  title="No transactions yet"
                  action={
                    // phones: the form is folded away until asked for
                    !adding && (
                      <Button className="lg:hidden" onClick={openAdd}>
                        <Plus /> Add a transaction
                      </Button>
                    )
                  }
                >
                  Nothing recorded in {monthName}.<span className="hidden lg:inline"> Use the form to add one.</span>
                </EmptyState>
              ))}

            <TransactionList
              transactions={transactions}
              categories={categories}
              accounts={accountNames}
              goals={goalNames}
              rules={rules}
              onUpdate={view.update}
              onRemove={view.remove}
              highlight={searching ? q : undefined}
            />

            {partial && (
              <p className="border-t px-5 py-3 text-center text-xs text-muted-foreground">
                Showing the newest {SEARCH_LIMIT} of {search.count}. Add a filter to narrow it down.
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}

// Compact tile so three fit side by side on a phone; the icon carries the colour, the value stays in text ink
type StatProps = { label: string; shortLabel?: string; value: string; icon: LucideIcon; color?: string }

// shortLabel replaces label on phones, where three tiles share one row
function Stat({ label, shortLabel, value, icon: Icon, color }: StatProps) {
  return (
    <Card size="sm" className="justify-between gap-2 px-3 sm:px-4">
      <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary sm:size-8"
          style={color ? { backgroundColor: `color-mix(in srgb, ${color} 16%, var(--card))`, color } : undefined}
        >
          <Icon className="size-3.5 sm:size-4" aria-hidden="true" />
        </span>
        {shortLabel ? (
          <>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
      </p>
      <p className="text-sm font-extrabold tracking-tight sm:text-xl">{value}</p>
    </Card>
  )
}
