// ATM-style amount entry: digits fill in from the right, so typing 1 2 5 0 gives
// 0.01 → 0.12 → 1.25 → 12.50 and there's no need to type the decimal point.
// Values are plain strings like "12.50" ('' when empty), the same as the forms already use.

// The database stores up to 9,999,999,999.99; 11 digits keeps well inside that
export const MAX_DIGITS = 11

// Whatever is in the box after a key press → the amount. Only the digits count, so a typed "."
// changes nothing, and typing the full "12.50" still gives 12.50.
export function amountFromTyping(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS)
  if (!digits) return ''
  const padded = digits.padStart(3, '0')
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`
}

// Pasted text is read as a normal amount: "RM 1,234.5" is 1234.50, not 12.345
export function amountFromPaste(text: string): string | null {
  const m = /^\s*(?:rm|myr)?\s*-?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*$/i.exec(text)
  if (!m) return null
  const value = Number(m[1].replace(/,/g, ''))
  if (!(value > 0)) return ''
  const fixed = value.toFixed(2)
  return fixed.replace('.', '').length > MAX_DIGITS ? null : fixed
}

// "1234.50" → "1,234.50" for display
export function formatAmountInput(value: string): string {
  if (!value) return ''
  const [whole, cents = '00'] = value.split('.')
  return `${Number(whole).toLocaleString('en-MY')}.${cents.padEnd(2, '0').slice(0, 2)}`
}
