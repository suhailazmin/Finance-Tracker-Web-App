import { describe, expect, it } from 'vitest'
import { Car, ChartNoAxesCombined, CreditCard, Ellipsis, House, PiggyBank, ShieldCheck, Store, Tag, Utensils } from 'lucide-react'
import schema from '../../supabase/schema.sql?raw'
import { iconForName } from './categoryIcons'
import { DEFAULT_CATEGORIES, categoryHint, keywordsOf, missingDefaults } from './defaultCategories'

// what accounts created before this change started with
const OLD_DEFAULTS = [
  ...['Groceries', 'Petrol', 'Food', 'Bills', 'Transport', 'Shopping', 'Others'].map((name) => ({ name, type: 'expense' as const })),
  ...['Salary', 'Other Income'].map((name) => ({ name, type: 'income' as const })),
]

describe('missingDefaults', () => {
  it('suggests only what an older account is missing, counting old names that cover a new one', () => {
    expect(missingDefaults(OLD_DEFAULTS).map((d) => d.name)).toEqual([
      'Housing',
      'Health & Medical',
      'Entertainment',
      'Education',
      'Family & Personal',
      'Travel',
      'Insurance',
      'Gifts & Donations',
      'Debt & Loan Payments',
      'Savings & Investments',
      'Credit Card Payment',
      'Own Account Transfer',
      'Freelance & Side Income',
      'Business Income',
      'Bonus & Rewards',
      'Investment Returns',
      'Allowance',
      'Refund',
      'Transfer from Savings',
    ])
  })

  it('ignores case and checks the type', () => {
    expect(missingDefaults([{ name: 'housing', type: 'expense' }]).some((d) => d.name === 'Housing')).toBe(false)
    expect(missingDefaults([{ name: 'Refund', type: 'expense' }]).some((d) => d.name === 'Refund')).toBe(true)
  })

  it('suggests everything for an empty account, and nothing once all are there', () => {
    expect(missingDefaults([])).toHaveLength(DEFAULT_CATEGORIES.length)
    expect(missingDefaults(DEFAULT_CATEGORIES)).toEqual([])
  })
})

describe('the recommended list', () => {
  it('marks savings, card bills and own-account moves as transfers, and refunds as refunds', () => {
    const kind = (name: string) => DEFAULT_CATEGORIES.find((d) => d.name === name)?.kind ?? 'normal'
    expect(['Savings & Investments', 'Credit Card Payment', 'Own Account Transfer', 'Transfer from Savings'].map(kind)).toEqual(['transfer', 'transfer', 'transfer', 'transfer'])
    expect(kind('Refund')).toBe('refund')
    expect(kind('Debt & Loan Payments')).toBe('normal') // loan repayments are still money spent
    // refunds only make sense on the income side
    expect(DEFAULT_CATEGORIES.filter((d) => d.kind === 'refund').every((d) => d.type === 'income')).toBe(true)
  })

  it('has 17 expense and 9 income categories with unique names', () => {
    expect(DEFAULT_CATEGORIES.filter((d) => d.type === 'expense')).toHaveLength(17)
    expect(DEFAULT_CATEGORIES.filter((d) => d.type === 'income')).toHaveLength(9)
    expect(new Set(DEFAULT_CATEGORIES.map((d) => d.name)).size).toBe(DEFAULT_CATEGORIES.length)
  })

  it('never gives one keyword to two categories', () => {
    const all = DEFAULT_CATEGORIES.flatMap(keywordsOf).map((k) => k.keyword)
    expect(all.length).toBe(new Set(all).size)
  })

  it('gives every category its own icon, not the fallback tag', () => {
    for (const d of DEFAULT_CATEGORIES) expect(iconForName(d.name), d.name).not.toBe(Tag)
  })

  it('picks the right icon where words overlap', () => {
    expect(iconForName('Business Income')).toBe(Store) // not a bus
    expect(iconForName('Transportation')).toBe(Car)
    expect(iconForName('Car loan')).toBe(CreditCard)
    expect(iconForName('Debt & Loan Payments')).toBe(CreditCard) // not a salary "pay"
    expect(iconForName('Insurance')).toBe(ShieldCheck)
    expect(iconForName('Savings & Investments')).toBe(PiggyBank)
    expect(iconForName('Investment Returns')).toBe(ChartNoAxesCombined)
    expect(iconForName('Housing')).toBe(House)
    expect(iconForName('Food & Drinks')).toBe(Utensils)
    expect(iconForName('Other Income')).toBe(Ellipsis)
  })

  it('has a hint for each recommended name', () => {
    expect(categoryHint('food & drinks', 'expense')).toBe('Restaurants, groceries, coffee, food delivery')
    expect(categoryHint('Petrol', 'expense')).toBeUndefined()
  })
})

describe('supabase/schema.sql', () => {
  it('seeds new accounts with exactly this list and its keywords', () => {
    for (const d of DEFAULT_CATEGORIES) {
      expect(schema, d.name).toContain(`(new.id, '${d.name.replace(/'/g, "''")}', '${d.type}', '${d.color}', '${d.kind ?? 'normal'}')`)
      for (const k of keywordsOf(d)) expect(schema, k.keyword).toContain(`('${k.keyword}', '${d.name.replace(/'/g, "''")}', '${d.type}', ${k.priority})`)
    }
  })
})
