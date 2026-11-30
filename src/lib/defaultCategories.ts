import type { Category, CategoryKind, TransactionType } from './types'

// Monetra's recommended categories. New accounts start with these (supabase/schema.sql seeds the
// same list, and a test keeps the two in step); existing accounts are offered the missing ones on
// the Categories page.

export type DefaultCategory = {
  name: string
  type: TransactionType
  color: string
  hint: string // what belongs in it
  kind?: CategoryKind // transfers and refunds don't count as plain spending or income (src/lib/totals.ts)
  aliases?: string[] // older default names that already cover it ("Food" for Food & Drinks)
  // auto-categorize keywords added with it; priority 10 beats a general keyword (AEON CREDIT vs AEON)
  keywords?: (string | [string, number])[]
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  // ---------- expenses ----------
  {
    name: 'Food & Drinks',
    type: 'expense',
    color: '#dc2626',
    hint: 'Restaurants, groceries, coffee, food delivery',
    aliases: ['Food'],
    keywords: [['GRABFOOD', 10], 'FOODPANDA', 'SHOPEEFOOD', 'MCDONALD', 'KFC', 'MAMAK', 'TEALIVE', 'STARBUCKS', 'ZUS COFFEE', 'JAYA GROCER', 'VILLAGE GROCER', 'LOTUS', 'MYDIN', 'AEON', '99 SPEEDMART', 'NSK', 'GIANT'],
  },
  {
    name: 'Transportation',
    type: 'expense',
    color: '#7c3aed',
    hint: 'Petrol, toll, parking, public transport, Grab',
    aliases: ['Transport'],
    keywords: [['GRAB', 1], 'PETRONAS', 'SHELL', 'PETRON', 'BHP', 'CALTEX', 'RAPID KL', 'MRT', 'LRT', 'PLUS', 'SMARTTAG', 'PARKING'],
  },
  { name: 'Housing', type: 'expense', color: '#92400e', hint: 'Rent, maintenance, household expenses', keywords: ['RENT', 'SEWA'] },
  { name: 'Shopping', type: 'expense', color: '#db2777', hint: 'Clothes, electronics, personal purchases', keywords: ['SHOPEE', 'LAZADA', 'UNIQLO'] },
  {
    name: 'Bills & Utilities',
    type: 'expense',
    color: '#2563eb',
    hint: 'Electricity, water, internet, phone bills',
    aliases: ['Bills'],
    keywords: ['TNB', 'AIR SELANGOR', 'UNIFI', 'MAXIS', 'CELCOM', 'DIGI', 'U MOBILE', 'ASTRO', 'IWK'],
  },
  { name: 'Health & Medical', type: 'expense', color: '#0891b2', hint: 'Medicine, clinic, hospital, dental', keywords: ['GUARDIAN', 'WATSONS', 'CARING PHARMACY', 'KLINIK', 'CLINIC', 'HOSPITAL'] },
  { name: 'Entertainment', type: 'expense', color: '#c026d3', hint: 'Games, movies, subscriptions, hobbies', keywords: ['NETFLIX', 'SPOTIFY', 'DISNEY', 'GSC', 'TGV', 'STEAM'] },
  { name: 'Education', type: 'expense', color: '#ca8a04', hint: 'Courses, books, tuition, learning materials', keywords: ['UDEMY', 'COURSERA', 'MPH', 'TUITION'] },
  { name: 'Family & Personal', type: 'expense', color: '#0d9488', hint: 'Family support, personal care, grooming', keywords: ['BARBER', 'SALON'] },
  { name: 'Travel', type: 'expense', color: '#16a34a', hint: 'Hotels, flights, holidays, travel activities', keywords: ['AIRASIA', 'AGODA', 'BOOKING.COM', 'MALAYSIA AIRLINES', 'KLOOK', 'HOTEL'] },
  { name: 'Insurance', type: 'expense', color: '#059669', hint: 'Medical, life, vehicle and other insurance', keywords: ['PRUDENTIAL', 'AIA', 'GREAT EASTERN', 'ALLIANZ', 'ETIQA', 'TAKAFUL'] },
  { name: 'Gifts & Donations', type: 'expense', color: '#ea580c', hint: 'Gifts, charity, contributions', keywords: ['ZAKAT', 'DERMA'] },
  { name: 'Debt & Loan Payments', type: 'expense', color: '#64748b', hint: 'Car loan, personal loan, PTPTN', keywords: ['PTPTN', ['AEON CREDIT', 10], 'LOAN'] },
  {
    name: 'Savings & Investments',
    type: 'expense',
    color: '#059669',
    hint: 'Money put into savings or investments. Not counted as spending',
    kind: 'transfer',
    keywords: ['ASB', 'TABUNG HAJI', 'STASHAWAY'],
  },
  {
    name: 'Credit Card Payment',
    type: 'expense',
    color: '#7c3aed',
    hint: 'Paying your card bill. Not counted again if you record the card’s purchases',
    kind: 'transfer',
    keywords: ['CREDIT CARD', 'CARD PAYMENT', 'CC PAYMENT'],
  },
  {
    name: 'Own Account Transfer',
    type: 'expense',
    color: '#0891b2',
    hint: 'Moving money to another of your own accounts. Not spending',
    kind: 'transfer',
    keywords: ['OWN ACCOUNT', 'OWN ACC'],
  },
  { name: 'Other Expenses', type: 'expense', color: '#64748b', hint: 'Expenses that don’t fit elsewhere', aliases: ['Others'] },

  // ---------- income ----------
  { name: 'Salary', type: 'income', color: '#059669', hint: 'Monthly salary, wages', keywords: ['SALARY', 'GAJI'] },
  { name: 'Freelance & Side Income', type: 'income', color: '#0d9488', hint: 'Part-time work, freelance jobs', keywords: ['FREELANCE'] },
  { name: 'Business Income', type: 'income', color: '#2563eb', hint: 'Business sales and profits' },
  { name: 'Bonus & Rewards', type: 'income', color: '#ca8a04', hint: 'Bonus, incentives, cashback rewards', keywords: ['BONUS', 'CASHBACK'] },
  { name: 'Investment Returns', type: 'income', color: '#16a34a', hint: 'Dividends, interest, investment profits', keywords: ['DIVIDEND', 'HIBAH'] },
  { name: 'Allowance', type: 'income', color: '#7c3aed', hint: 'Family allowance, study allowance', keywords: ['ALLOWANCE', 'ELAUN'] },
  { name: 'Refund', type: 'income', color: '#db2777', hint: 'Money back on purchases. Lowers your spending', kind: 'refund', keywords: ['REFUND'] },
  { name: 'Transfer from Savings', type: 'income', color: '#0891b2', hint: 'Money moved in from your own savings or accounts. Not income', kind: 'transfer' },
  { name: 'Other Income', type: 'income', color: '#64748b', hint: 'Gifts, one-off income, miscellaneous' },
]

const key = (s: string) => s.trim().toLowerCase()

// The recommended categories this account doesn't have yet (by name, or an older name for it)
export function missingDefaults(categories: Pick<Category, 'name' | 'type'>[]): DefaultCategory[] {
  const have = new Set(categories.map((c) => `${c.type}:${key(c.name)}`))
  return DEFAULT_CATEGORIES.filter((d) => ![d.name, ...(d.aliases ?? [])].some((n) => have.has(`${d.type}:${key(n)}`)))
}

// "What belongs in it", for a category that has a recommended name
export function categoryHint(name: string, type: TransactionType): string | undefined {
  return DEFAULT_CATEGORIES.find((d) => d.type === type && key(d.name) === key(name))?.hint
}

export const keywordsOf = (d: DefaultCategory) =>
  (d.keywords ?? []).map((k) => (typeof k === 'string' ? { keyword: k, priority: 0 } : { keyword: k[0], priority: k[1] }))
