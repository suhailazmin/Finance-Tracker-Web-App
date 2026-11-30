import Field from './Field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { CategoryKind, TransactionType } from '../lib/types'

const OPTIONS: Record<TransactionType, { value: CategoryKind; label: string; explain: string }[]> = {
  expense: [
    { value: 'normal', label: 'Spending', explain: 'Counts towards your expenses and budgets.' },
    {
      value: 'transfer',
      label: 'Transfer: not spending',
      explain:
        'Money moving to your own savings or another of your accounts, or paying a credit card bill whose purchases you already record. Left out of expenses, budgets and the forecast.',
    },
  ],
  income: [
    { value: 'normal', label: 'Income', explain: 'Counts as money you earned.' },
    { value: 'transfer', label: 'Transfer: not income', explain: 'Money moving in from your own savings or another of your accounts. Left out of income.' },
    { value: 'refund', label: 'Refund: lowers spending', explain: 'Money back on something you bought. Takes it off your expenses instead of counting as income.' },
  ],
}

// "Counts as": how a category's transactions count in totals (src/lib/totals.ts)
export default function KindSelect({ type, value, onChange }: { type: TransactionType; value: CategoryKind; onChange: (kind: CategoryKind) => void }) {
  const options = OPTIONS[type]
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <Field label="Counts as" hint={current.explain}>
      <NativeSelect className="w-full" value={current.value} onChange={(e) => onChange(e.target.value as CategoryKind)}>
        {options.map((o) => (
          <NativeSelectOption key={o.value} value={o.value}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}
