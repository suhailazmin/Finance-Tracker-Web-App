import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { format } from 'date-fns'
import { Camera, Loader2, Sparkles, X } from 'lucide-react'
import Field from './Field'
import { FormMessage } from './Feedback'
import SegmentedControl from './SegmentedControl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { findRule } from '../lib/categorize'
import type { Account, Category, CategoryRule, SavingsGoal, Transaction, TransactionInput, TransactionType } from '../lib/types'
import GoalSelect from './GoalSelect'
import MoneyInput from './MoneyInput'
import { formatAmountInput } from '../lib/moneyInput'
import { scanReceipt, shrinkPhoto, type ScanOutcome } from '../lib/receiptScan'

type Props = {
  categories: Category[]
  // your accounts; the form asks which one when there are any
  accounts?: Account[]
  // savings goals a transfer can count towards
  goals?: SavingsGoal[]
  rules?: CategoryRule[]
  initial?: Transaction
  onSubmit: (input: TransactionInput) => Promise<string | undefined>
  onCancel?: () => void
}

// Positive RM amount with at most 2 decimal places, e.g. 12, 12.5, 12.50
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/

const LAST_ACCOUNT = 'monetra:last-account'
const lastAccount = () => {
  try {
    return localStorage.getItem(LAST_ACCOUNT) ?? ''
  } catch {
    return ''
  }
}

export default function TransactionForm({ categories, accounts = [], goals = [], rules = [], initial, onSubmit, onCancel }: Props) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [date, setDate] = useState(() => initial?.date ?? format(new Date(), 'yyyy-MM-dd'))
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(initial ? initial.amount.toFixed(2) : '')
  // null until the user picks a category themselves; until then the rules decide
  const [chosenCategoryId, setChosenCategoryId] = useState<string | null>(initial ? (initial.category_id ?? '') : null)
  // new transactions start on the account used last time
  const [accountId, setAccountId] = useState(() => initial?.account_id ?? lastAccount())
  const accountChoice = accounts.some((a) => a.id === accountId) ? accountId : ''
  const [goalId, setGoalId] = useState(initial?.goal_id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // receipt scanning (new transactions only): the photo is read on the server and not kept
  const photoInput = useRef<HTMLInputElement>(null)
  const [scanning, setScanning] = useState(false)
  const [scan, setScan] = useState<{ preview: string; result: ScanOutcome } | null>(null)
  // set while the receipt is being read on the phone (when Claude can't be used)
  const [phoneProgress, setPhoneProgress] = useState<number | null>(null)
  const [scanError, setScanError] = useState('')

  const options = categories.filter((c) => c.type === type)

  // Auto-categorization: only use a rule whose category fits the current type
  const rule = findRule(description, rules)
  const autoCategoryId = rule && options.some((c) => c.id === rule.category_id) ? rule.category_id : ''
  // a category deleted since (say, on another device) can't be saved: it counts as Uncategorized
  const chosenExists = !chosenCategoryId || categories.length === 0 || categories.some((c) => c.id === chosenCategoryId)
  const categoryId = (chosenExists ? chosenCategoryId : '') ?? autoCategoryId
  const isAuto = chosenCategoryId === null && autoCategoryId !== ''
  // a transfer (to savings, or back out of it) can count towards a goal
  const goalShown = goals.length > 0 && (categories.find((c) => c.id === categoryId)?.kind === 'transfer' || Boolean(initial?.goal_id))

  function changeType(next: TransactionType) {
    setType(next)
    // a category only belongs to one type, so drop the user's pick if it no longer fits
    if (!categories.some((c) => c.id === chosenCategoryId && c.type === next)) setChosenCategoryId(null)
  }

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same photo can be picked again
    if (!file) return
    setScanning(true)
    setScanError('')
    setScan(null)
    try {
      const photo = await shrinkPhoto(file)
      // a receipt is spending, never a transfer between your own accounts
      const choices = categories.filter((c) => c.type === 'expense' && c.kind !== 'transfer').map((c) => ({ id: c.id, name: c.name }))
      const result = await scanReceipt(photo.data, choices, setPhoneProgress)
      setType('expense')
      setAmount(result.currency === 'MYR' ? result.amount : '')
      if (result.date) setDate(result.date)
      if (result.merchant) setDescription(result.merchant)
      // your own auto-categorise rule for this shop wins over Claude's suggestion
      const own = findRule(result.merchant, rules)
      const ruleFits = own && categories.some((c) => c.id === own.category_id && c.type === 'expense')
      setChosenCategoryId(ruleFits ? null : result.category_id)
      setScan({ preview: photo.preview, result })
      setError('')
    } catch (err) {
      setScanError((err as Error).message)
    } finally {
      setScanning(false)
      setPhoneProgress(null)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cleanAmount = amount.trim().replace(/,/g, '')
    if (!AMOUNT_PATTERN.test(cleanAmount) || Number(cleanAmount) <= 0) {
      setError('Enter an amount above RM 0.')
      return
    }
    if (!description.trim()) {
      setError('Enter a description.')
      return
    }

    setSaving(true)
    const message = await onSubmit({
      type,
      date,
      description: description.trim(),
      amount: Number(cleanAmount),
      category_id: categoryId || null,
      // only sent when you have accounts, so saving works before the accounts migration. A transfer's
      // accounts aren't shown here, so editing one leaves them as they are.
      ...(accounts.length && !initial?.to_account_id ? { account_id: accountChoice || null } : {}),
      // only sent when a goal is (or was) picked, so saving works before the goal-links migration
      ...(goalShown && (goalId || initial?.goal_id) ? { goal_id: goals.some((g) => g.id === goalId) ? goalId : null } : {}),
    })
    setSaving(false)

    if (message) {
      setError(message)
    } else {
      setError('')
      try {
        if (accounts.length) localStorage.setItem(LAST_ACCOUNT, accountChoice)
      } catch {
        // storage blocked: it just won't be remembered
      }
      if (!initial) {
        // keep date and type for quick entry of the next transaction
        setDescription('')
        setAmount('')
        setChosenCategoryId(null)
        setScan(null)
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!initial && (
        <div className="space-y-2">
          <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          <Button type="button" variant="outline" className="w-full" disabled={scanning} onClick={() => photoInput.current?.click()}>
            {scanning ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Camera aria-hidden="true" />}
            {!scanning
              ? 'Scan receipt'
              : phoneProgress === null
                ? 'Reading your receipt…'
                : `Reading it on your phone… ${Math.round(phoneProgress * 100)}%`}
          </Button>
          {scanError && <FormMessage>{scanError}</FormMessage>}
          {scan && (
            <div role="status" className="flex items-center gap-3 rounded-lg border bg-muted/40 p-2 pr-1">
              <img src={scan.preview} alt="Your receipt" className="size-12 shrink-0 rounded-md object-cover" />
              <p className="min-w-0 flex-1 text-sm">
                {scan.result.readOnPhone ? (
                  <>
                    {scan.result.readOnPhone}, so this was read on your phone: free, but less accurate.{' '}
                    {scan.result.amount ? 'Check the amount, date and shop before adding it.' : 'It couldn’t find the total, so enter the amount.'}
                  </>
                ) : scan.result.currency === 'MYR' ? (
                  <>Filled in from your receipt. Check the amount, then add it.</>
                ) : (
                  <>
                    This receipt is in {scan.result.currency} {formatAmountInput(scan.result.amount)}. Enter what it cost in RM.
                  </>
                )}
              </p>
              <Button type="button" variant="ghost" size="icon" aria-label="Dismiss" onClick={() => setScan(null)}>
                <X aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}

      <SegmentedControl
        label="Transaction type"
        value={type}
        onChange={changeType}
        options={[
          { value: 'expense', label: 'Expense', activeClassName: 'text-brand-orange-ink' },
          { value: 'income', label: 'Income', activeClassName: 'text-primary' },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (RM)">
          <MoneyInput value={amount} onChange={setAmount} required />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>

      <Field label="Description">
        <Input
          placeholder={type === 'expense' ? 'e.g. Petronas Jalan Ampang' : 'e.g. October salary'}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
          required
        />
      </Field>

      <Field
        label="Category"
        hint={
          isAuto &&
          rule && (
            <span className="inline-flex items-center gap-1 text-primary">
              <Sparkles className="size-3" aria-hidden="true" />
              Picked automatically because it contains “{rule.keyword}”
            </span>
          )
        }
      >
        <NativeSelect className="w-full" value={categoryId} onChange={(e) => setChosenCategoryId(e.target.value)}>
          <NativeSelectOption value="">Uncategorized</NativeSelectOption>
          {options.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      {goalShown && <GoalSelect goals={goals} value={goalId} onChange={setGoalId} direction={type === 'income' ? 'out' : 'in'} />}

      {accounts.length > 0 && !initial?.to_account_id && (
        <Field label={type === 'income' ? 'Into account' : 'From account'} hint="Keeps that account’s balance up to date.">
          <NativeSelect className="w-full" value={accountChoice} onChange={(e) => setAccountId(e.target.value)}>
            <NativeSelectOption value="">No account</NativeSelectOption>
            {accounts.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}

      {error && <FormMessage>{error}</FormMessage>}

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : initial ? 'Save changes' : 'Add transaction'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
