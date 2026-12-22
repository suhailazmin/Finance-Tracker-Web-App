import { useState, type FormEvent } from 'react'
import { addMonths, format, isAfter, startOfDay, startOfMonth } from 'date-fns'
import { Check, Copy, DatabaseZap, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import CategoryIcon from '../components/CategoryIcon'
import DetailsSheet, { DetailList, DetailRow } from '../components/DetailsSheet'
import EmptyState from '../components/EmptyState'
import FormSheet from '../components/FormSheet'
import { usePhoneForm } from '../hooks/usePhoneForm'
import { useIsMobile } from '@/hooks/use-mobile'
import { ErrorAlert, FormMessage } from '../components/Feedback'
import Field from '../components/Field'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import SegmentedControl from '../components/SegmentedControl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { useCategories } from '../hooks/useCategories'
import { useCategoryRules } from '../hooks/useCategoryRules'
import { useAccounts } from '../hooks/useAccounts'
import { useRecurring } from '../hooks/useRecurring'
import { findRule } from '../lib/categorize'
import { formatRM } from '../lib/format'
import { monthKey, nextOccurrence, occurrenceIn, ordinal } from '../lib/recurring'
import type { Account, Category, CategoryRule, RecurringInput, RecurringTransaction, SavingsGoal, TransactionType } from '../lib/types'
import GoalSelect from '../components/GoalSelect'
import { useSavingsGoals } from '../hooks/useSavingsGoals'
import migrationSql from '../../supabase/migrations/20261127_recurring_transactions.sql?raw'
import { sumRM } from '../lib/money'
import { countsAsTransfer, kindsOf } from '../lib/totals'
import { choicesFor } from '../lib/undo'
import { toast } from 'sonner'
import MoneyInput from '../components/MoneyInput'

// Positive RM amount with at most 2 decimal places
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/

export default function Recurring() {
  const { categories } = useCategories()
  const { rules } = useCategoryRules()
  const { items, loaded, error, missingTable, add, update, remove, setActive } = useRecurring()
  const { active: activeAccounts, withDeleted: accountNames } = useAccounts()
  const { goals, withDeleted: goalNames } = useSavingsGoals()
  // computers: the list gets the full width and the form slides in from the right (#add); phones
  // keep the form above the list
  const wide = !useIsMobile()
  const newItem = usePhoneForm('#add')

  // transfers (to savings, card bills) aren't spending or income, but they do use up the money
  const kinds = kindsOf(categories)
  const isTransfer = (i: RecurringTransaction) => countsAsTransfer(i, kinds)
  const monthly = (type: TransactionType, transfers = false) =>
    sumRM(items.filter((i) => i.active && i.type === type && isTransfer(i) === transfers).map((i) => i.amount))
  const moneyIn = monthly('income')
  const moneyOut = monthly('expense')
  const movedOut = sumRM([monthly('expense', true), -monthly('income', true)])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring"
        description="Salary, rent and bills that repeat every month. Monetra adds them for you, or asks first."
        actions={
          wide &&
          !missingTable && (
            <Button onClick={newItem.show}>
              <Plus /> New recurring item
            </Button>
          )
        }
      />
      {error && <ErrorAlert message={error} />}

      {missingTable ? (
        <SetupNotice />
      ) : (
        <div className={cn('grid grid-cols-1 items-start gap-6', !wide && 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]')}>
          {wide ? (
            <FormSheet
              id="add"
              open={newItem.open}
              onClose={newItem.hide}
              title="New recurring item"
              description="Added every month on its day, or after you confirm."
            >
              <RecurringForm
                categories={categories}
                accounts={activeAccounts}
                goals={goals}
                rules={rules}
                onSubmit={async (input) => {
                  const message = await add(input)
                  if (!message) newItem.hide()
                  return message
                }}
              />
            </FormSheet>
          ) : (
            <SectionCard title="New recurring item" icon={Plus} className="lg:sticky lg:top-24">
              <RecurringForm categories={categories} accounts={activeAccounts} goals={goals} rules={rules} onSubmit={add} />
            </SectionCard>
          )}

          <div className="space-y-4">
            {items.some((i) => i.active) && (
              <div className="grid grid-cols-3 gap-3">
                <MiniStat label="In each month" value={formatRM(moneyIn)} />
                <MiniStat label="Out each month" value={formatRM(moneyOut)} />
                <MiniStat label="Left over" value={formatRM(sumRM([moneyIn, -moneyOut, -movedOut]))} />
              </div>
            )}
            {movedOut > 0 && (
              <p className="-mt-1 text-xs text-muted-foreground">
                {formatRM(movedOut)} a month moves to savings or other accounts. It’s taken off Left over but isn’t counted as spending.
              </p>
            )}
            <Card className="gap-0 py-0">
              <div className="flex items-center gap-3 border-b px-5 py-4">
                <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
                  <Repeat className="size-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold">Every month</h2>
                  <p className="text-sm text-muted-foreground">
                    {items.length} item{items.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              {loaded && items.length === 0 ? (
                <EmptyState
                  title="Nothing recurring yet"
                  action={
                    wide && (
                      <Button onClick={newItem.show}>
                        <Plus /> Add your first one
                      </Button>
                    )
                  }
                >
                  Add your salary, rent, Unifi or phone bill and it will be entered every month.
                </EmptyState>
              ) : (
                <ul className="divide-y divide-border/70">
                  {items.map((item) => (
                    <RecurringRow
                      key={item.id}
                      item={item}
                      categories={categories}
                      accounts={choicesFor(accountNames, item.account_id)}
                      goals={choicesFor(goalNames, item.goal_id)}
                      rules={rules}
                      onUpdate={(input) => update(item.id, input)}
                      onRemove={() => remove(item.id, item.description)}
                      onToggle={async () => {
                        const error = await setActive(item, !item.active)
                        if (error) toast.error(`Couldn’t ${item.active ? 'pause' : 'resume'} ${item.description}`, { description: error })
                        else
                          toast.success(`${item.description} ${item.active ? 'paused' : 'resumed'}`, {
                            description: item.active ? 'It won’t be added until you resume it.' : 'It will be added again from its next due date.',
                          })
                      }}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm" className="gap-1 px-3 sm:px-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="text-sm font-extrabold tracking-tight sm:text-lg">{value}</p>
    </Card>
  )
}

// ---------- add / edit form ----------

type FormProps = {
  categories: Category[]
  accounts?: Account[]
  goals?: SavingsGoal[]
  rules: CategoryRule[]
  initial?: RecurringTransaction
  onSubmit: (input: RecurringInput) => Promise<string | undefined>
  onCancel?: () => void
}

function RecurringForm({ categories, accounts = [], goals = [], rules, initial, onSubmit, onCancel }: FormProps) {
  const [accountId, setAccountId] = useState(initial?.account_id ?? '')
  const [goalId, setGoalId] = useState(initial?.goal_id ?? '')
  const [today] = useState(() => startOfDay(new Date()))
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(initial ? initial.amount.toFixed(2) : '')
  const [chosenCategory, setChosenCategory] = useState<string | null>(initial ? (initial.category_id ?? '') : null)
  const [day, setDay] = useState(initial?.day_of_month ?? today.getDate())
  const [autoAdd, setAutoAdd] = useState(initial?.auto_add ?? true)
  const [startThisMonth, setStartThisMonth] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const options = categories.filter((c) => c.type === type)
  const rule = findRule(description, rules)
  const autoCategory = rule && options.some((c) => c.id === rule.category_id) ? rule.category_id : ''
  const categoryId = chosenCategory ?? autoCategory
  // a monthly transfer to savings can count towards a goal each month
  const goalShown = goals.length > 0 && (categories.find((c) => c.id === categoryId)?.kind === 'transfer' || Boolean(initial?.goal_id))

  const thisMonthDate = occurrenceIn(today, day)
  const nextMonthDate = occurrenceIn(addMonths(today, 1), day)
  const thisMonthPassed = !isAfter(thisMonthDate, today)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const clean = amount.trim().replace(/,/g, '')
    if (!description.trim()) return setMessage({ ok: false, text: 'Add a description, e.g. Unifi.' })
    if (!AMOUNT_PATTERN.test(clean) || Number(clean) <= 0) {
      return setMessage({ ok: false, text: 'Enter an amount above RM 0.' })
    }
    setBusy(true)
    const error = await onSubmit({
      description: description.trim(),
      amount: Number(clean),
      type,
      category_id: categoryId || null,
      day_of_month: day,
      auto_add: autoAdd,
      active: initial?.active ?? true,
      // only sent when you have accounts, so saving works before the accounts migration
      ...(accounts.length ? { account_id: accountId || null } : {}),
      // only sent when a goal is (or was) picked, so saving works before the goal-links migration
      ...(goalShown && (goalId || initial?.goal_id) ? { goal_id: goalId || null } : {}),
      start_month: initial?.start_month ?? monthKey(startThisMonth ? today : addMonths(startOfMonth(today), 1)),
    })
    setBusy(false)
    if (error) return setMessage({ ok: false, text: error })
    if (!initial) {
      const addedNow = autoAdd && startThisMonth && thisMonthPassed
      setMessage(null)
      toast.success('Recurring item added', {
        description: addedNow ? `${description.trim()}, including this month’s entry on ${format(thisMonthDate, 'd MMM')}` : description.trim(),
      })
      setDescription('')
      setAmount('')
      setChosenCategory(null)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SegmentedControl
        label="Type"
        value={type}
        onChange={(t: TransactionType) => {
          setType(t)
          if (!categories.some((c) => c.id === chosenCategory && c.type === t)) setChosenCategory(null)
        }}
        options={[
          { value: 'expense', label: 'Bill / expense', activeClassName: 'text-brand-orange-ink' },
          { value: 'income', label: 'Income', activeClassName: 'text-primary' },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Description">
          <Input
            placeholder={type === 'expense' ? 'e.g. Unifi' : 'e.g. Salary'}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={200}
            required
          />
        </Field>
        <Field label="Amount (RM)" hint={!autoAdd ? 'A typical amount; you can change it each month.' : undefined}>
          <MoneyInput value={amount} onChange={setAmount} required />
        </Field>
        <Field label="Category" hint={chosenCategory === null && autoCategory ? '✨ Picked from your rules' : undefined}>
          <NativeSelect className="w-full" value={categoryId} onChange={(e) => setChosenCategory(e.target.value)}>
            <NativeSelectOption value="">Uncategorized</NativeSelectOption>
            {options.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>
                {c.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {goalShown && <GoalSelect goals={goals} value={goalId} onChange={setGoalId} direction={type === 'income' ? 'out' : 'in'} />}
        {accounts.length > 0 && (
          <Field label={type === 'income' ? 'Into account' : 'Paid from'}>
            <NativeSelect className="w-full" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <NativeSelectOption value="">No account</NativeSelectOption>
              {accounts.map((a) => (
                <NativeSelectOption key={a.id} value={a.id}>
                  {a.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
        <Field label="Day of the month" hint={day > 28 ? 'In shorter months it uses the last day.' : undefined}>
          <NativeSelect className="w-full" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <NativeSelectOption key={d} value={d}>
                {ordinal(d)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">When it’s due</p>
        <SegmentedControl
          label="When it's due"
          value={autoAdd ? 'auto' : 'ask'}
          onChange={(v) => setAutoAdd(v === 'auto')}
          options={[
            { value: 'auto', label: 'Add automatically' },
            { value: 'ask', label: 'Ask me first' },
          ]}
        />
        <p className="text-xs text-muted-foreground">
          {autoAdd
            ? 'Best for fixed amounts like salary, rent or Unifi.'
            : 'Shows on your dashboard to confirm the amount; best for bills that change, like TNB.'}
        </p>
      </div>

      {!initial && (
        <Field label="Starting">
          <NativeSelect className="w-full" value={startThisMonth ? 'this' : 'next'} onChange={(e) => setStartThisMonth(e.target.value === 'this')}>
            <NativeSelectOption value="this">
              This month, {format(thisMonthDate, 'd MMM')}
              {thisMonthPassed ? (autoAdd ? ' (added now)' : ' (asks now)') : ''}
            </NativeSelectOption>
            <NativeSelectOption value="next">Next month, {format(nextMonthDate, 'd MMM')}</NativeSelectOption>
          </NativeSelect>
          {autoAdd && startThisMonth && thisMonthPassed && (
            <span className="text-xs text-brand-orange-ink">
              Already entered this month’s one yourself? Choose next month so it isn’t added twice.
            </span>
          )}
        </Field>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {initial ? <Check /> : <Repeat />}
          {busy ? 'Saving…' : initial ? 'Save changes' : 'Add recurring item'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      {message && <FormMessage ok={message.ok}>{message.text}</FormMessage>}
    </form>
  )
}

// ---------- list row ----------

type RowProps = {
  item: RecurringTransaction
  categories: Category[]
  accounts: Account[]
  goals: SavingsGoal[]
  rules: CategoryRule[]
  onUpdate: (input: Partial<RecurringInput>) => Promise<string | undefined>
  onRemove: () => Promise<string | undefined>
  onToggle: () => Promise<string | undefined>
}

function RecurringRow({ item, categories, accounts, goals, rules, onUpdate, onRemove, onToggle }: RowProps) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState(false)
  const category = categories.find((c) => c.id === item.category_id)

  if (editing) {
    return (
      <li className="p-5">
        <RecurringForm
          accounts={accounts}
          goals={goals}
          categories={categories}
          rules={rules}
          initial={item}
          onSubmit={async (input) => {
            const error = await onUpdate(input)
            if (!error) {
              setEditing(false)
              toast.success('Changes saved', { description: input.description })
            }
            return error
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }

  const account = accounts.find((a) => a.id === item.account_id)
  const goal = goals.find((g) => g.id === item.goal_id)
  const amount = (
    <>
      {item.type === 'income' ? '+' : '−'}
      {formatRM(item.amount)}
    </>
  )
  const schedule = `Monthly on the ${ordinal(item.day_of_month)}`
  const status = !item.active ? (
    <Badge variant="outline">Paused</Badge>
  ) : item.auto_add ? (
    <Badge variant="secondary">Auto</Badge>
  ) : (
    <Badge className="bg-brand-orange/20 text-brand-orange-ink">Ask first</Badge>
  )
  async function toggle() {
    setBusy(true)
    await onToggle()
    setBusy(false)
  }

  return (
    <li className={cn('flex items-center gap-1 px-2 py-1.5 transition-colors hover:bg-muted/40 sm:pr-5', !item.active && 'opacity-60')}>
      <DetailsSheet
        open={details}
        onOpenChange={setDetails}
        icon={<CategoryIcon category={category} className="size-11" />}
        title={item.description}
        description={schedule}
      >
        <p className={cn('mt-4 text-3xl font-extrabold tracking-tight', item.type === 'income' ? 'text-primary' : 'text-foreground')}>{amount}</p>
        <DetailList>
          <DetailRow label="Type">{item.type === 'income' ? 'Income' : 'Expense'}</DetailRow>
          <DetailRow label="Category">{category?.name ?? 'Uncategorized'}</DetailRow>
          {account && <DetailRow label="Account">{account.name}</DetailRow>}
          {goal && <DetailRow label="Savings goal">{item.type === 'income' ? `Taken from ${goal.name}` : `Counts towards ${goal.name}`}</DetailRow>}
          <DetailRow label="Next">{item.active ? format(nextOccurrence(item), 'EEE, d MMM yyyy') : 'Paused'}</DetailRow>
          <DetailRow label="Adding it">{item.auto_add ? 'Automatically' : 'Asks you first'}</DetailRow>
        </DetailList>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            onClick={() => {
              setDetails(false)
              setEditing(true)
            }}
          >
            <Pencil /> Edit
          </Button>
          <Button variant="outline" disabled={busy} onClick={toggle}>
            {item.active ? (
              <>
                <Pause /> Pause
              </>
            ) : (
              <>
                <Play /> Resume
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDetails(false)
              void onRemove()
            }}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 /> Delete
          </Button>
        </div>
      </DetailsSheet>
      {/* the row itself opens the details */}
      <button
        type="button"
        onClick={() => setDetails(true)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-haspopup="dialog"
      >
        <CategoryIcon category={category} />
        {/* the amount shares the name's line, so the schedule underneath gets the full width */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-sm font-bold">
              <span className="truncate">{item.description}</span>
              {status}
            </p>
            <p className={cn('text-sm font-extrabold whitespace-nowrap', item.type === 'income' ? 'text-primary' : 'text-foreground')}>{amount}</p>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {schedule}
            {item.active && ` · Next: ${format(nextOccurrence(item), 'd MMM')}`}
          </p>
        </div>
      </button>
      {/* one-click pause, edit and delete where there's room; on phones they're in the
          details the row opens, so the name and schedule get the full width */}
      <div className="hidden sm:flex">
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          onClick={toggle}
          aria-label={item.active ? `Pause ${item.description}` : `Resume ${item.description}`}
          title={item.active ? 'Pause' : 'Resume'}
          className="text-muted-foreground hover:text-primary"
        >
          {item.active ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${item.description}`}
          title="Edit"
          className="text-muted-foreground hover:text-primary"
        >
          <Pencil />
        </Button>
        <Button
          onClick={onRemove}
          variant="ghost"
          size="icon"
          aria-label={`Delete ${item.description}`}
          title="Delete"
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  )
}

// ---------- shown until the database has the new table ----------

function SetupNotice() {
  const [copied, setCopied] = useState(false)
  return (
    <SectionCard
      title="One-time setup needed"
      description="Recurring items need a new table in your Supabase database."
      icon={DatabaseZap}
      tone="orange"
    >
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Open your project in the Supabase dashboard.</li>
        <li>
          Go to <strong>SQL Editor → New query</strong>.
        </li>
        <li>
          Paste the SQL below and click <strong>Run</strong>, then refresh this page.
        </li>
      </ol>
      <div className="relative mt-4">
        <pre className="max-h-64 overflow-auto rounded-xl bg-brand-ink p-4 text-xs leading-relaxed text-brand-ivory">{migrationSql}</pre>
        <Button
          size="sm"
          variant="secondary"
          className="absolute top-2 right-2"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(migrationSql)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            } catch {
              // clipboard blocked: the text can still be selected by hand
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy SQL'}
        </Button>
      </div>
    </SectionCard>
  )
}
