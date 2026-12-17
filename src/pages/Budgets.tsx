import { useState, type FormEvent } from 'react'
import { addMonths, format, startOfMonth } from 'date-fns'
import { CircleDashed, Copy, Target } from 'lucide-react'
import BudgetMeter from '../components/BudgetMeter'
import CategoryIcon from '../components/CategoryIcon'
import { ErrorAlert, FormMessage } from '../components/Feedback'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import MonthPicker from '../components/MonthPicker'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { useRecurring } from '../hooks/useRecurring'
import { useTransactions } from '../hooks/useTransactions'
import { monthProgress, spentByCategory } from '../lib/budget'
import { countsAsTransfer, forTotals, kindsOf } from '../lib/totals'
import { forecastMonth, isCurrentMonth } from '../lib/forecast'
import { formatRM } from '../lib/format'
import type { Budget, Category } from '../lib/types'
import { sumRM } from '../lib/money'
import { toast } from 'sonner'
import MoneyInput from '../components/MoneyInput'

// Positive RM amount with at most 2 decimal places
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/

export default function Budgets() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [copyMessage, setCopyMessage] = useState('')
  const { categories } = useCategories()
  const { transactions: monthTransactions } = useTransactions(month)
  const { items: allRecurring } = useRecurring()
  const [today] = useState(() => new Date())
  // transfers aren't spending and can't have a budget; refunds lower spending (src/lib/totals.ts)
  const kinds = kindsOf(categories)
  const transactions = forTotals(monthTransactions, kinds)
  const recurring = allRecurring.filter((r) => !countsAsTransfer(r, kinds))
  // month-end forecast per category, only for the month we're in
  const projectedFor = (categoryId: string) =>
    isCurrentMonth(month, today) ? forecastMonth(transactions, recurring, today, categoryId).projected : undefined
  const { budgets, loading, error, set, remove, copyFromPreviousMonth } = useBudgets(month)

  const spentIn = spentByCategory(transactions)
  const budgetByCategory = new Map(budgets.map((b) => [b.category_id, b]))
  const expenseCategories = categories.filter((c) => c.type === 'expense' && c.kind !== 'transfer')
  const budgeted = expenseCategories.filter((c) => budgetByCategory.has(c.id))
  // the rest go in one compact list, biggest spending first; nothing spent sorts last
  const unbudgeted = expenseCategories
    .filter((c) => !budgetByCategory.has(c.id))
    .sort((a, b) => (spentIn.get(b.id) ?? 0) - (spentIn.get(a.id) ?? 0))

  const totalLimit = sumRM(budgets.map((b) => b.limit_amount))
  const totalSpent = sumRM(budgets.map((b) => spentIn.get(b.category_id) ?? 0))
  const totalProjected = isCurrentMonth(month, today) ? sumRM(budgets.map((b) => projectedFor(b.category_id) ?? 0)) : undefined
  const pace = monthProgress(month)
  const previousName = format(addMonths(month, -1), 'MMMM')

  async function handleCopy() {
    const { error, copied } = await copyFromPreviousMonth()
    if (error) return setCopyMessage(error)
    setCopyMessage('')
    if (copied) toast.success(`Copied ${copied} budget${copied === 1 ? '' : 's'} from ${previousName}`)
    else toast(`No budgets in ${previousName} to copy`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        description="Monthly spending limits for each category."
        actions={<MonthPicker month={month} onChange={(m) => { setMonth(m); setCopyMessage('') }} />}
      />
      {error && <ErrorAlert message={error} />}

      {budgets.length > 0 && (
        <SectionCard
          title="Total"
          icon={Target}
          actions={
            <p className="text-sm text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground">{formatRM(totalSpent)}</span> of {formatRM(totalLimit)}
            </p>
          }
        >
          <BudgetMeter spent={totalSpent} limit={totalLimit} pace={pace} projected={totalProjected} />
          {pace > 0 && pace < 1 && (
            <p className="mt-2 text-xs text-muted-foreground">
              The grey line marks today: {Math.round(pace * 100)}% of {format(month, 'MMMM')} has passed.
            </p>
          )}
        </SectionCard>
      )}

      {!loading && budgets.length === 0 && (
        <SectionCard>
          <p className="text-sm text-muted-foreground">
            No budgets for {format(month, 'MMMM yyyy')} yet. Set a limit below, or:
          </p>
          <Button variant="outline" onClick={handleCopy} className="mt-3">
            <Copy />
            Copy {previousName}’s budgets
          </Button>
          {copyMessage && <FormMessage className="mt-2">{copyMessage}</FormMessage>}
        </SectionCard>
      )}

      {budgeted.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {budgeted.map((c) => {
            const budget = budgetByCategory.get(c.id)!
            return (
              <BudgetCard
                key={c.id}
                category={c}
                budget={budget}
                spent={spentIn.get(c.id) ?? 0}
                pace={pace}
                projected={projectedFor(c.id)}
                onSave={(limit) => set(c.id, limit)}
                onRemove={() => remove(budget.id, `${c.name} · ${formatRM(budget.limit_amount)} a month`)}
              />
            )
          })}
        </div>
      )}

      {!loading && unbudgeted.length > 0 && (
        <SectionCard
          title="No budget yet"
          description="Spending in these categories isn’t limited."
          tone="orange"
          icon={CircleDashed}
        >
          <ul className="-my-2 divide-y divide-border/70">
            {unbudgeted.map((c) => (
              <UnbudgetedRow key={c.id} category={c} spent={spentIn.get(c.id) ?? 0} onSave={(limit) => set(c.id, limit)} />
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  )
}

type SaveLimit = (limit: number) => Promise<string | undefined>

type CardProps = {
  category: Category
  budget: Budget
  spent: number
  pace: number
  projected?: number // month-end forecast, current month only
  onSave: SaveLimit
  onRemove: () => void
}

function BudgetCard({ category, budget, spent, pace, projected, onSave, onRemove }: CardProps) {
  const [editing, setEditing] = useState(false)

  return (
    <Card className="gap-0 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-2.5 text-sm font-bold">
          <CategoryIcon category={category} className="size-9" />
          {category.name}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{formatRM(spent)}</span> of {formatRM(budget.limit_amount)}
        </span>
      </div>

      {editing ? (
        <LimitForm category={category} initial={budget.limit_amount} onSave={onSave} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="mt-3">
            <BudgetMeter spent={spent} limit={budget.limit_amount} pace={pace} projected={projected} />
            {projected !== undefined && projected > 0 && spent <= budget.limit_amount && (
              <p className={`mt-1.5 text-xs ${projected > budget.limit_amount ? 'font-semibold text-brand-orange-ink' : 'text-muted-foreground'}`}>
                About {formatRM(Math.round(projected))} by month end at this pace
                {projected > budget.limit_amount && `, ${formatRM(Math.max(1, Math.round(projected - budget.limit_amount)))} over the limit`}
              </p>
            )}
          </div>
          <div className="mt-2 -ml-2.5 flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)} className="text-primary hover:text-primary">
              Change limit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              Remove
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}

// One line in the "No budget yet" list; Set budget opens the limit form in place
function UnbudgetedRow({ category, spent, onSave }: { category: Category; spent: number; onSave: SaveLimit }) {
  const [editing, setEditing] = useState(false)

  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <CategoryIcon category={category} className="size-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{category.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {spent > 0 ? `${formatRM(spent)} spent` : 'Nothing spent'}
          </p>
        </div>
        {!editing && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(true)}
            className="-mr-2.5 text-primary hover:text-primary"
            aria-label={`Set budget for ${category.name}`}
          >
            Set budget
          </Button>
        )}
      </div>
      {editing && <LimitForm category={category} onSave={onSave} onDone={() => setEditing(false)} />}
    </li>
  )
}

type LimitFormProps = {
  category: Category
  initial?: number
  onSave: SaveLimit
  onDone: () => void
}

function LimitForm({ category, initial, onSave, onDone }: LimitFormProps) {
  const [value, setValue] = useState(() => (initial ? initial.toFixed(2) : ''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const clean = value.trim().replace(/,/g, '')
    if (!AMOUNT_PATTERN.test(clean) || Number(clean) <= 0) {
      setError('Enter an amount above RM 0.')
      return
    }
    setBusy(true)
    const message = await onSave(Number(clean))
    setBusy(false)
    if (message) return setError(message)
    onDone()
    toast.success(`${category.name} budget saved`, { description: `${formatRM(Number(clean))} a month` })
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">RM</span>
      <MoneyInput
        autoFocus
        value={value}
        onChange={setValue}
        aria-label={`Monthly limit for ${category.name}`}
        className="w-32"
      />
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </Button>
      <Button type="button" variant="outline" onClick={onDone}>
        Cancel
      </Button>
      {error && <FormMessage className="w-full">{error}</FormMessage>}
    </form>
  )
}
