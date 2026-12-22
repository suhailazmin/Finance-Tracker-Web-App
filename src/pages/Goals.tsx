import { useState, type FormEvent } from 'react'
import { addMonths, startOfMonth } from 'date-fns'
import { ArrowUpDown, LifeBuoy, Minus, Pencil, PiggyBank, Plus, Trash2, X } from 'lucide-react'
import { ErrorAlert, FormMessage } from '../components/Feedback'
import EmptyState from '../components/EmptyState'
import FormSheet from '../components/FormSheet'
import { Card } from '@/components/ui/card'
import { useIsMobile } from '@/hooks/use-mobile'
import GoalForm from '../components/GoalForm'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import SegmentedControl from '../components/SegmentedControl'
import { Button } from '@/components/ui/button'
import GoalProgress from '../components/GoalProgress'
import { useMonthlyTotals } from '../hooks/useMonthlyTotals'
import { useSavingsGoals } from '../hooks/useSavingsGoals'
import { usePhoneForm } from '../hooks/usePhoneForm'
import { cn } from '@/lib/utils'
import { formatRM } from '../lib/format'
import { celebrate } from '../lib/motion'
import { EMERGENCY_FUND_NAME, averageMonthlyExpenses, roundUpTo100 } from '../lib/goals'
import type { SavingsGoal, SavingsGoalInput } from '../lib/types'
import { toast } from 'sonner'
import MoneyInput from '../components/MoneyInput'

// Positive RM amount with at most 2 decimal places
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/

export default function Goals() {
  const { goals, loaded, error, progressComplete, add, update, remove, contribute } = useSavingsGoals()
  const hasEmergencyFund = goals.some((g) => g.name.trim().toLowerCase() === EMERGENCY_FUND_NAME.toLowerCase())
  // phones: the new-goal form is folded away until asked for, unless there are no goals yet
  const newGoal = usePhoneForm('#add')
  const folds = loaded && goals.length > 0
  // computers: the goals get the full width and New goal slides in from the right
  const wide = !useIsMobile()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Savings goals"
        description="Track what you’re saving towards and how much to put aside each month."
        actions={
          wide && (
            <Button onClick={newGoal.show}>
              <Plus /> New goal
            </Button>
          )
        }
      />
      {error && <ErrorAlert message={error} />}

      {loaded && !hasEmergencyFund && <EmergencyFundSuggestion onCreate={add} />}

      {goals.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              progressLocked={!progressComplete}
              onUpdate={(input) => update(g.id, input)}
              onContribute={(amount) => contribute(g, amount)}
              onRemove={() => remove(g.id, g.name)}
            />
          ))}
        </div>
      )}

      {wide ? (
        <>
          {loaded && goals.length === 0 && (
            <Card>
              <EmptyState
                title="No goals yet"
                action={
                  <Button onClick={newGoal.show}>
                    <Plus /> Add your first goal
                  </Button>
                }
              >
                A goal shows how much to put aside each month to reach it by your date.
              </EmptyState>
            </Card>
          )}
          <FormSheet
            id="add"
            open={newGoal.open}
            onClose={newGoal.hide}
            title="New goal"
            description="What you’re saving towards, how much, and by when."
          >
            <GoalForm
              onSubmit={async (input) => {
                const message = await add(input)
                if (!message) newGoal.hide()
                return message
              }}
            />
          </FormSheet>
        </>
      ) : (
        <>
          {folds && !newGoal.open && (
            <Button variant="outline" className="lg:hidden" onClick={newGoal.show}>
              <Plus /> New goal
            </Button>
          )}
          <div id="add" className={cn('scroll-mt-24', folds && !newGoal.open && 'hidden lg:block')}>
            <SectionCard
              title="New goal"
              icon={Plus}
              actions={
                folds && (
                  <Button variant="ghost" size="sm" className="lg:hidden" onClick={newGoal.hide}>
                    <X /> Close
                  </Button>
                )
              }
            >
              <GoalForm onSubmit={add} />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  )
}

function EmergencyFundSuggestion({ onCreate }: { onCreate: (input: SavingsGoalInput) => Promise<string | undefined> }) {
  const [months, setMonths] = useState<3 | 6>(6)
  const [showForm, setShowForm] = useState(false)
  // the last three complete months, so this month's partial spending doesn't drag the average down
  const [lastFullMonth] = useState(() => addMonths(startOfMonth(new Date()), -1))
  const { totals, loading } = useMonthlyTotals(lastFullMonth, 3)
  const average = averageMonthlyExpenses(totals)
  const target = roundUpTo100(average * months)

  return (
    <SectionCard
      title="Start an emergency fund"
      icon={LifeBuoy}
      tone="orange"
      className="bg-gradient-to-br from-brand-orange/10 to-card ring-brand-orange/25"
    >
      <p className="text-sm text-muted-foreground">
        An emergency fund covers job loss, medical bills or car repairs without debt. A common guide is{' '}
        <strong className="text-foreground">3–6 months of expenses</strong>.
      </p>

      {loading ? (
        <p className="mt-3 text-sm text-muted-foreground">Working out your average spending…</p>
      ) : average > 0 ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            You spent about <strong className="text-foreground">{formatRM(average)}</strong> a month recently.
          </p>
          <SegmentedControl
            label="Months of expenses"
            className="inline-grid"
            value={months}
            onChange={setMonths}
            options={[
              { value: 3, label: '3 months' },
              { value: 6, label: '6 months' },
            ]}
          />
          <p className="text-sm">
            Suggested target: <strong className="text-lg tabular-nums">{formatRM(target)}</strong>
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Add a few months of transactions and you’ll get a suggested target based on your spending.
        </p>
      )}

      {showForm ? (
        <div className="mt-4 border-t pt-4">
          <GoalForm
            defaults={{ name: EMERGENCY_FUND_NAME, target_amount: target || undefined }}
            onSubmit={onCreate}
            onCancel={() => setShowForm(false)}
          />
        </div>
      ) : (
        <Button onClick={() => setShowForm(true)} className="mt-4">
          Set up emergency fund
        </Button>
      )}
    </SectionCard>
  )
}

type GoalCardProps = {
  goal: SavingsGoal
  progressLocked: boolean // linked transfers didn't load: progress shown is only the hand-entered part
  onUpdate: (input: SavingsGoalInput) => Promise<string | undefined>
  onContribute: (amount: number) => Promise<string | undefined>
  onRemove: () => Promise<string | undefined>
}

function GoalCard({ goal, progressLocked, onUpdate, onContribute, onRemove }: GoalCardProps) {
  const [editing, setEditing] = useState(false)
  // adding to or withdrawing from the goal: folded into one button until it's needed
  const [moving, setMoving] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function move(e: FormEvent, direction: 1 | -1) {
    e.preventDefault()
    const clean = amount.trim().replace(/,/g, '')
    if (!AMOUNT_PATTERN.test(clean) || Number(clean) <= 0) {
      return setMessage({ ok: false, text: 'Enter an amount above RM 0.' })
    }
    const value = Number(clean)
    if (direction === -1 && value > goal.current_amount) {
      return setMessage({ ok: false, text: `You can withdraw at most ${formatRM(goal.current_amount)}.` })
    }
    setBusy(true)
    const error = await onContribute(direction * value)
    setBusy(false)
    if (error) {
      setMessage({ ok: false, text: error })
    } else {
      setMessage(null)
      const reached =
        direction === 1 && goal.target_amount > 0 && goal.current_amount < goal.target_amount && goal.current_amount + value >= goal.target_amount
      if (reached) {
        celebrate()
        toast.success(`🎉 You reached “${goal.name}”!`, { description: `${formatRM(goal.target_amount)} saved. Well done.` })
      } else {
        toast.success(`${direction === 1 ? 'Added' : 'Withdrew'} ${formatRM(value)}`, { description: goal.name })
      }
      closeMove()
    }
  }

  function closeMove() {
    setMoving(false)
    setDirection(1)
    setAmount('')
    setMessage(null)
  }

  if (editing) {
    return (
      <SectionCard title={`Edit “${goal.name}”`} icon={Pencil}>
        <GoalForm
          initial={goal}
          progressLocked={progressLocked}
          onSubmit={async (input) => {
            const error = await onUpdate(input)
            if (!error) setEditing(false)
            return error
          }}
          onCancel={() => setEditing(false)}
        />
      </SectionCard>
    )
  }

  return (
    <SectionCard
      title={goal.name}
      icon={PiggyBank}
      tone="orange"
      actions={
        <div className="-mr-2 flex">
          <Button variant="ghost" size="icon" onClick={() => setEditing(true)} aria-label={`Edit ${goal.name}`} title="Edit">
            <Pencil />
          </Button>
          <Button
            onClick={onRemove}
            variant="ghost"
            size="icon"
            aria-label={`Delete ${goal.name}`}
            title="Delete"
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </div>
      }
    >
      <GoalProgress goal={goal} />
      {moving ? (
        <form onSubmit={(e) => move(e, direction)} className="mt-4 space-y-3 rounded-xl bg-muted/50 p-3">
          <SegmentedControl
            label={`Add to or withdraw from ${goal.name}`}
            value={direction}
            onChange={(d) => {
              setDirection(d)
              setMessage(null)
            }}
            options={[
              { value: 1, label: 'Add' },
              { value: -1, label: 'Withdraw' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">RM</span>
            <MoneyInput value={amount} onChange={setAmount} aria-label={`Amount for ${goal.name}`} className="w-28" autoFocus />
            <Button type="submit" disabled={busy}>
              {direction === 1 ? <Plus /> : <Minus />}
              {direction === 1 ? 'Add savings' : 'Withdraw'}
            </Button>
            <Button type="button" variant="ghost" onClick={closeMove}>
              Cancel
            </Button>
          </div>
          {direction === -1 && !message && <p className="text-xs text-muted-foreground">You can withdraw up to {formatRM(goal.current_amount)}.</p>}
          {message && <FormMessage ok={message.ok}>{message.text}</FormMessage>}
        </form>
      ) : (
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => setMoving(true)}
          disabled={progressLocked}
          title={progressLocked ? 'Can’t be changed until linked transfers load' : undefined}
        >
          <ArrowUpDown />
          Add or withdraw
        </Button>
      )}
    </SectionCard>
  )
}
