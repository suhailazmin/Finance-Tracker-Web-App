import { describe, expect, it } from 'vitest'
import { amountFromPaste, amountFromTyping, formatAmountInput } from './moneyInput'

// what the box holds after each key, starting from `start`
const type = (keys: string, start = '') =>
  [...keys].reduce<string[]>((steps, key) => {
    const before = steps.at(-1) ?? start
    const shown = formatAmountInput(before)
    steps.push(key === '⌫' ? amountFromTyping(shown.slice(0, -1)) : amountFromTyping(shown + key))
    return steps
  }, [])

describe('amountFromTyping', () => {
  it('fills digits in from the right, like an ATM', () => {
    expect(type('1250')).toEqual(['0.01', '0.12', '1.25', '12.50'])
  })

  it('ignores a typed decimal point, so typing "12.50" in full still works', () => {
    expect(type('12.50').at(-1)).toBe('12.50')
  })

  it('removes the last digit with backspace, and empties at zero', () => {
    expect(type('⌫⌫⌫⌫', '12.50')).toEqual(['1.25', '0.12', '0.01', ''])
  })

  it('ignores leading zeros and anything that is not a digit', () => {
    expect(amountFromTyping('0')).toBe('')
    expect(amountFromTyping('00.05')).toBe('0.05')
    expect(amountFromTyping('RM 1,234.56')).toBe('1234.56')
  })

  it('stops at 11 digits', () => {
    expect(amountFromTyping('123456789012345')).toBe('123456789.01')
  })
})

describe('amountFromPaste', () => {
  it('reads pasted amounts the normal way', () => {
    expect(amountFromPaste('RM 1,234.5')).toBe('1234.50')
    expect(amountFromPaste('12')).toBe('12.00')
    expect(amountFromPaste('0.99')).toBe('0.99')
    expect(amountFromPaste(' -45.90 ')).toBe('45.90')
  })

  it('refuses text that is not an amount', () => {
    expect(amountFromPaste('Grab ride')).toBeNull()
    expect(amountFromPaste('12.345')).toBeNull()
  })
})

describe('formatAmountInput', () => {
  it('adds thousands separators', () => {
    expect(formatAmountInput('1234567.80')).toBe('1,234,567.80')
    expect(formatAmountInput('0.05')).toBe('0.05')
    expect(formatAmountInput('12.5')).toBe('12.50')
    expect(formatAmountInput('')).toBe('')
  })
})
