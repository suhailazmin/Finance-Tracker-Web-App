import type { ComponentProps, SyntheticEvent } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { amountFromPaste, amountFromTyping, formatAmountInput } from '../lib/moneyInput'

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  value: string // "12.50", or '' when empty
  onChange: (value: string) => void
}

// Amount box that fills in from the right, like an ATM: type 1 2 5 0 for RM 12.50, no decimal
// point needed. Phones show the number pad. Pasting "RM 1,234.50" reads it as written.
export default function MoneyInput({ value, onChange, placeholder = '0.00', ...props }: Props) {
  // digits always go in at the end, so keep the cursor there. A selection is left alone, so
  // select-all then typing (or delete) replaces the amount as usual.
  const toEnd = (e: SyntheticEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const end = el.value.length
    if (el.selectionStart === el.selectionEnd && el.selectionStart !== end) el.setSelectionRange(end, end)
  }

  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      data-money=""
      placeholder={placeholder}
      value={formatAmountInput(value)}
      onChange={(e) => onChange(amountFromTyping(e.target.value))}
      onPaste={(e) => {
        const pasted = amountFromPaste(e.clipboardData.getData('text'))
        if (pasted === null) return // not an amount: let the digits be typed in as usual
        e.preventDefault()
        onChange(pasted)
      }}
      onSelect={toEnd}
      onFocus={(e) => {
        toEnd(e)
        props.onFocus?.(e)
      }}
      className={cn('text-right tabular-nums', props.className)}
    />
  )
}
