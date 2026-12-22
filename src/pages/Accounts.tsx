import { useState, type FormEvent } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeftRight, Archive, ArchiveRestore, Landmark, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import AccountIcon from '../components/AccountIcon'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import FormSheet from '../components/FormSheet'
import { ErrorAlert, FormMessage } from '../components/Feedback'
import Field from '../components/Field'
import InfoTip from '../components/InfoTip'
import MigrationNotice from '../components/MigrationNotice'
import MoneyInput from '../components/MoneyInput'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { useAccounts } from '../hooks/useAccounts'
import { usePhoneForm } from '../hooks/usePhoneForm'
import { useIsMobile } from '@/hooks/use-mobile'
import { ACCOUNT_TYPES, accountTypeLabel, balanceDate, isDebt } from '../lib/accounts'
import { formatRM } from '../lib/format'
import type { Account, AccountInput, AccountType, SavingsGoal } from '../lib/types'
import CountUp from '../components/CountUp'
import GoalSelect from '../components/GoalSelect'
import { useSavingsGoals } from '../hooks/useSavingsGoals'
import migrationSql from '../../supabase/migrations/20261202_accounts.sql?raw'

const today = () => format(new Date(), 'yyyy-MM-dd')

export default function Accounts() {
  const accounts = useAccounts()
  const { goals } = useSavingsGoals()
  const { loaded, missingTable, error, active, balances, assets, owed, netWorth } = accounts
  const archived = accounts.accounts.filter((a) => a.archived)
  // phones: your accounts first, each form folded away until asked for (computers show both)
  const addForm = usePhoneForm('#add')
  const moveForm = usePhoneForm('#move', 'input[data-money]')
  const noAccounts = loaded && active.length === 0 // then the form is the next step, so it stays open
  // computers: the list gets the full width and each form slides in from the right, opened from the
  // page header (or a link to #add / #move)
  const wide = !useIsMobile()
  const canMove = active.length >= 2
  const closeOnSuccess = (form: { hide: () => void }) => (message: string | undefined) => {
    if (!message) form.hide()
    return message
  }
  const close = (form: { hide: () => void }) => (
    <Button variant="ghost" size="sm" className="lg:hidden" onClick={form.hide}>
      <X /> Close
    </Button>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts"
        description="What’s in each of your accounts, and what you’re worth overall."
        actions={
          wide &&
          !missingTable && (
            <div className="flex flex-wrap items-center gap-2">
              {canMove && (
                <Button variant="outline" onClick={moveForm.show}>
                  <ArrowLeftRight /> Move money
                </Button>
              )}
              <Button onClick={addForm.show}>
                <Plus /> Add an account
              </Button>
            </div>
          )
        }
      />
      {error && <ErrorAlert message={error} />}

      {missingTable ? (
        <MigrationNotice what="Accounts" file="supabase/migrations/20261202_accounts.sql" sql={migrationSql} />
      ) : (
        <div className={cn('grid grid-cols-1 items-start gap-6', !wide && 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]')}>
          {wide ? (
            <>
              <FormSheet
                id="add"
                open={addForm.open}
                onClose={addForm.hide}
                title="Add an account"
                description="With what your bank or e-wallet app shows today."
              >
                <AccountForm onSubmit={(input) => accounts.add(input).then(closeOnSuccess(addForm))} existing={accounts.accounts} />
              </FormSheet>
              {canMove && (
                <FormSheet
                  id="move"
                  open={moveForm.open}
                  onClose={moveForm.hide}
                  title="Move money"
                  description="Between two of your accounts. Not counted as spending or income."
                  focus="input[data-money]"
                >
                  <TransferForm accounts={active} goals={goals} onTransfer={(input) => accounts.transfer(input).then(closeOnSuccess(moveForm))} />
                </FormSheet>
              )}
            </>
          ) : (
            <div className="order-2 space-y-6 lg:sticky lg:top-24 lg:order-1">
              <div id="add" className={cn('scroll-mt-24', !addForm.open && !noAccounts && 'hidden lg:block')}>
                <SectionCard title="Add an account" icon={Plus} actions={!noAccounts && close(addForm)}>
                  <AccountForm onSubmit={accounts.add} existing={accounts.accounts} />
                </SectionCard>
              </div>
              {active.length >= 2 && (
                <div id="move" className={cn('scroll-mt-24', !moveForm.open && 'hidden lg:block')}>
                  <SectionCard
                    title="Move money"
                    description="Between two of your accounts. Not counted as spending or income."
                    icon={ArrowLeftRight}
                    tone="orange"
                    actions={close(moveForm)}
                  >
                    <TransferForm accounts={active} goals={goals} onTransfer={accounts.transfer} />
                  </SectionCard>
                </div>
              )}
            </div>
          )}

          <div className="order-1 space-y-6 lg:order-2">
            {active.length > 0 && (
              <Card className="gap-1 px-5 py-5">
                <p className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
                  Net worth <InfoTip term="netWorth" />
                </p>
                <p className={cn('text-3xl font-extrabold tracking-tight', netWorth < 0 && 'text-destructive')}>
                  {netWorth < 0 ? '−' : ''}
                  <CountUp value={Math.abs(netWorth)} duration={1100} />
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatRM(assets)} in your accounts{owed > 0 && <> · {formatRM(owed)} owed on cards</>}
                </p>
              </Card>
            )}

            <Card className="gap-0 py-0">
              <div className="flex items-center gap-3 border-b px-5 py-4">
                <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
                  <Landmark className="size-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold">Your accounts</h2>
                  <p className="text-sm text-muted-foreground">Balances from what you’ve recorded</p>
                </div>
              </div>
              {loaded && active.length === 0 ? (
                <EmptyState
                  title="No accounts yet"
                  action={
                    wide && (
                      <Button onClick={addForm.show}>
                        <Plus /> Add your first account
                      </Button>
                    )
                  }
                >
                  Add your bank account, e-wallet, cash or credit card with today’s balance. Then pick the account when you add a transaction, and
                  Monetra keeps the balance up to date.
                </EmptyState>
              ) : (
                <ul className="divide-y divide-border/70">
                  {active.map((a) => (
                    <AccountRow
                      key={a.id}
                      account={a}
                      balance={balances.get(a.id) ?? 0}
                      onSave={(input) => accounts.update(a.id, input)}
                      onRemove={() => accounts.remove(a)}
                      existing={accounts.accounts}
                    />
                  ))}
                </ul>
              )}
              {archived.length > 0 && (
                <details className="border-t px-5 py-3 text-sm">
                  <summary className="cursor-pointer py-1 font-semibold text-primary">{archived.length} archived</summary>
                  <ul className="mt-2 space-y-2">
                    {archived.map((a) => (
                      <li key={a.id} className="flex items-center gap-3">
                        <AccountIcon account={a} className="size-8 opacity-60" />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{a.name}</span>
                        <Button variant="ghost" size="sm" onClick={() => accounts.update(a.id, { archived: false })}>
                          <ArchiveRestore /> Restore
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
            {/* phones: open a form when you need it */}
            {!noAccounts && (!addForm.open || (active.length >= 2 && !moveForm.open)) && (
              <div className="flex flex-wrap gap-2 lg:hidden">
                {!addForm.open && (
                  <Button variant="outline" onClick={addForm.show}>
                    <Plus /> Add an account
                  </Button>
                )}
                {active.length >= 2 && !moveForm.open && (
                  <Button variant="outline" onClick={moveForm.show}>
                    <ArrowLeftRight /> Move money
                  </Button>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Balances count the transactions you tag with each account from the date you added its balance. Compare with your bank app now and then,
              and edit the balance if they drift apart.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- add / edit ----------

function AccountForm({
  initial,
  existing,
  onSubmit,
  onCancel,
}: {
  initial?: Account
  existing: Account[]
  onSubmit: (input: AccountInput) => Promise<string | undefined>
  onCancel?: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [type, setType] = useState<AccountType>(initial?.type ?? 'bank')
  // what's shown is always positive: money in the account, or money owed on a card
  const [balance, setBalance] = useState(initial ? Math.abs(initial.opening_balance).toFixed(2) : '')
  const [overdrawn, setOverdrawn] = useState(initial ? initial.opening_balance < 0 && initial.type !== 'credit_card' : false)
  const [pickedDate, setPickedDate] = useState<string | null>(null) // set once the user picks a date
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const card = type === 'credit_card'
  const signed = (card || overdrawn ? -1 : 1) * Number(balance || 0)
  const date = balanceDate(initial, signed, pickedDate, today())
  const movedToToday = !!initial && !pickedDate && date !== initial.opening_date

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ')
    if (!clean) return setError('Give the account a name, e.g. Maybank savings.')
    if (existing.some((a) => a.id !== initial?.id && a.name.toLowerCase() === clean.toLowerCase()))
      return setError(`You already have an account called “${clean}”.`)
    setBusy(true)
    const message = await onSubmit({ name: clean, type, opening_balance: signed, opening_date: date, color: initial?.color ?? null })
    setBusy(false)
    if (message) return setError(message)
    setError('')
    toast.success(initial ? 'Account saved' : 'Account added', { description: clean })
    if (!initial) {
      setName('')
      setBalance('')
      setPickedDate(null)
    }
    onCancel?.()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maybank savings" maxLength={40} required />
        </Field>
        <Field label="Type" hint={ACCOUNT_TYPES.find((t) => t.value === type)?.hint}>
          <NativeSelect className="w-full" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {ACCOUNT_TYPES.map((t) => (
              <NativeSelectOption key={t.value} value={t.value}>
                {t.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label={<span className="inline-flex items-center gap-1">{card ? 'Amount you owe now (RM)' : 'Balance now (RM)'}</span>}
          hint={card ? 'From your card statement or app. 0 if it’s paid off.' : 'What your bank or e-wallet app shows today.'}
        >
          <MoneyInput value={balance} onChange={setBalance} />
        </Field>
        <Field
          label="As of"
          hint={
            movedToToday
              ? 'Moved to today, since you changed the balance. Transactions from this date count towards it.'
              : 'Transactions from this date count towards the balance.'
          }
        >
          <Input type="date" value={date} max={today()} onChange={(e) => setPickedDate(e.target.value)} required />
        </Field>
      </div>
      {!card && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={overdrawn} onChange={(e) => setOverdrawn(e.target.checked)} className="size-4 accent-primary" />
          The account is overdrawn (below zero)
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : initial ? 'Save' : 'Add account'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <InfoTip term="openingBalance" className="text-muted-foreground" />
      </div>
      {error && <FormMessage>{error}</FormMessage>}
    </form>
  )
}

function AccountRow({
  account,
  balance,
  existing,
  onSave,
  onRemove,
}: {
  account: Account
  balance: number
  existing: Account[]
  onSave: (input: Partial<AccountInput> & { archived?: boolean }) => Promise<string | undefined>
  onRemove: () => Promise<string | undefined>
}) {
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const archive = async () => {
    const error = await onSave({ archived: true })
    if (!error) toast.success(`${account.name} archived`, { description: 'Its transactions are kept. Restore it any time.' })
    return error
  }
  if (editing) {
    // archived accounts aren't in net worth, so archiving one that still holds money (or owes it) moves it
    const left = Math.round(balance * 100) / 100
    return (
      <li className="space-y-3 px-5 py-4">
        <AccountForm initial={account} existing={existing} onSubmit={onSave} onCancel={() => setEditing(false)} />
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={() => (left === 0 ? archive() : setConfirmArchive(true))}>
            <Archive /> Archive
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirm(true)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 /> Delete
          </Button>
        </div>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          icon={Trash2}
          destructive
          title={`Delete ${account.name}?`}
          description="Its transactions stay and show it as deleted, and transfers still count as transfers, not spending. You can undo for a few seconds. To keep its history in balances, archive it instead."
          confirmLabel="Delete account"
          onConfirm={onRemove}
        />
        <ConfirmDialog
          open={confirmArchive}
          onOpenChange={setConfirmArchive}
          icon={Archive}
          title={`Archive ${account.name}?`}
          description={
            left > 0
              ? `It still has ${formatRM(left)}. Archived accounts aren’t counted in your net worth, so it will go down by ${formatRM(left)}. If you’ve moved the money to another account, record that move first.`
              : `You still owe ${formatRM(-left)} on it. Archived accounts aren’t counted in your net worth, so it will go up by ${formatRM(-left)}, as if this were paid. If you’ve paid it off, record the payment first.`
          }
          confirmLabel="Archive anyway"
          onConfirm={archive}
        />
      </li>
    )
  }
  const debt = isDebt(account)
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <AccountIcon account={account} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{account.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {accountTypeLabel(account.type)} · since {format(parseISO(account.opening_date), 'd MMM yyyy')}
        </p>
      </div>
      <p className={cn('text-right text-sm font-extrabold whitespace-nowrap', balance < 0 && !debt && 'text-destructive')}>
        {debt ? (balance < 0 ? `${formatRM(-balance)} owed` : formatRM(balance)) : `${balance < 0 ? '−' : ''}${formatRM(Math.abs(balance))}`}
      </p>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setEditing(true)}
        aria-label={`Edit, archive or delete ${account.name}`}
        title="Edit"
        className="-mr-2 text-muted-foreground hover:text-primary"
      >
        <Pencil />
      </Button>
    </li>
  )
}

// ---------- transfer ----------

function TransferForm({
  accounts,
  goals,
  onTransfer,
}: {
  accounts: Account[]
  goals: SavingsGoal[]
  onTransfer: (input: { from: string; to: string; amount: number; date: string; description: string; goalId?: string }) => Promise<string | undefined>
}) {
  const [goalId, setGoalId] = useState('')
  const [from, setFrom] = useState(accounts[0]?.id ?? '')
  const [to, setTo] = useState(accounts[1]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? ''
  const toType = accounts.find((a) => a.id === to)?.type
  const intoSavings = goals.length > 0 && (toType === 'savings' || toType === 'investment')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (from === to) return setError('Pick two different accounts.')
    if (!(Number(amount) > 0)) return setError('Enter an amount above RM 0.')
    setBusy(true)
    const message = await onTransfer({
      from,
      to,
      amount: Number(amount),
      date,
      description: note.trim() || `Transfer: ${nameOf(from)} → ${nameOf(to)}`,
      goalId: intoSavings ? goalId || undefined : undefined,
    })
    setBusy(false)
    if (message) return setError(message)
    setError('')
    setAmount('')
    setNote('')
  }

  const picker = (value: string, set: (v: string) => void) => (
    <NativeSelect className="w-full" value={value} onChange={(e) => set(e.target.value)}>
      {accounts.map((a) => (
        <NativeSelectOption key={a.id} value={a.id}>
          {a.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From">{picker(from, setFrom)}</Field>
        <Field
          label="To"
          hint={
            accounts.find((a) => a.id === to)?.type === 'credit_card' ? 'Paying off the card: not spending, the purchases already were.' : undefined
          }
        >
          {picker(to, setTo)}
        </Field>
        <Field label="Amount (RM)">
          <MoneyInput value={amount} onChange={setAmount} required />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>
      {intoSavings && <GoalSelect goals={goals} value={goalId} onChange={setGoalId} />}
      <Field label="Note (optional)">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={from && to ? `Transfer: ${nameOf(from)} → ${nameOf(to)}` : 'e.g. Monthly ASB'}
          maxLength={120}
        />
      </Field>
      <Button type="submit" disabled={busy}>
        <ArrowLeftRight /> {busy ? 'Moving…' : 'Move money'}
      </Button>
      {error && <FormMessage>{error}</FormMessage>}
    </form>
  )
}
