import Field from './Field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { SavingsGoal } from '../lib/types'

// "Counts towards goal": links a savings transfer to a goal, so the goal's progress follows it
export default function GoalSelect({
  goals,
  value,
  onChange,
  direction = 'in',
}: {
  goals: SavingsGoal[]
  value: string
  onChange: (goalId: string) => void
  direction?: 'in' | 'out' // money put into savings, or taken back out
}) {
  return (
    <Field
      label={direction === 'in' ? 'Counts towards savings goal' : 'Taken from savings goal'}
      hint={direction === 'in' ? 'The goal’s progress goes up by this amount, and follows any change you make here later.' : 'The goal’s progress goes down by this amount.'}
    >
      <NativeSelect className="w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        <NativeSelectOption value="">No goal</NativeSelectOption>
        {goals.map((g) => (
          <NativeSelectOption key={g.id} value={g.id}>
            {g.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}
