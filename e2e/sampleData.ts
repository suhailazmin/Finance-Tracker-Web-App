// Made-up data for the browser tests: six months of a fictional person's spending (June to
// November 2026) plus the first eleven days of December, with four accounts, three savings goals,
// budgets and recurring items. The tests run with the clock fixed at 11 December 2026.
import type { Row, Tables } from './fakeDb'

export const TODAY = '2026-12-11T14:00:00+08:00' // a Friday afternoon in Kuala Lumpur

export const categories: Row[] = [
  { id: 'c-groc', name: 'Groceries', type: 'expense', color: '#16a34a', kind: 'normal' },
  { id: 'c-petrol', name: 'Petrol', type: 'expense', color: '#ea580c', kind: 'normal' },
  { id: 'c-food', name: 'Food', type: 'expense', color: '#dc2626', kind: 'normal' },
  { id: 'c-bills', name: 'Bills', type: 'expense', color: '#2563eb', kind: 'normal' },
  { id: 'c-transport', name: 'Transport', type: 'expense', color: '#7c3aed', kind: 'normal' },
  { id: 'c-shop', name: 'Shopping', type: 'expense', color: '#db2777', kind: 'normal' },
  { id: 'c-others', name: 'Others', type: 'expense', color: '#64748b', kind: 'normal' },
  { id: 'c-savings', name: 'Savings & Investments', type: 'expense', color: '#059669', kind: 'transfer' },
  { id: 'c-salary', name: 'Salary', type: 'income', color: '#059669', kind: 'normal' },
  { id: 'c-other-income', name: 'Other Income', type: 'income', color: '#0d9488', kind: 'normal' },
]

// a fixed pseudo-random sequence, so every run sees the same months
function sixMonths(): Row[] {
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
  const money = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 10) / 10
  const merchants: Record<string, string[]> = {
    'c-groc': ['Jaya Grocer', 'Lotus’s', 'Mydin', '99 Speedmart', 'AEON'],
    'c-petrol': ['Petronas Jalan Ampang', 'Shell Damansara', 'Petron Cheras'],
    'c-food': ['GrabFood Nasi Lemak', 'Mamak dinner', 'McDonald’s', 'KFC', 'Foodpanda Chicken Rice'],
    'c-transport': ['Grab ride', 'RapidKL top-up', 'PLUS toll'],
    'c-shop': ['Shopee order', 'Uniqlo', 'Lazada order'],
  }
  const ranges: Record<string, [number, number]> = {
    'c-groc': [40, 190],
    'c-food': [12, 65],
    'c-petrol': [60, 120],
    'c-transport': [8, 45],
    'c-shop': [60, 320],
  }
  const rows: Row[] = []
  const add = (date: string, description: string, amount: number, category_id: string, type = 'expense') =>
    rows.push({ id: `t${rows.length}`, date, description, amount, type, category_id, source: 'manual', created_at: `${date}T09:00:00Z` })
  const names = ['June', 'July', 'August', 'September', 'October', 'November']
  names.forEach((name, i) => {
    const m = `2026-${String(i + 6).padStart(2, '0')}`
    const d = (day: number) => `${m}-${String(day).padStart(2, '0')}`
    add(d(1), `${name} salary`, 5200, 'c-salary', 'income')
    if (i % 2 === 1) add(d(15), 'Freelance design job', money(400, 900), 'c-other-income', 'income')
    add(d(5), 'TNB electricity', money(140, 210), 'c-bills')
    add(d(6), 'Unifi fibre', 129, 'c-bills')
    add(d(8), 'Maxis postpaid', 98, 'c-bills')
    const count = Math.round(16 * (i === 5 ? 0.8 : 1 + (i % 3) * 0.15))
    for (let k = 0; k < count; k++) {
      const cat = pick(['c-groc', 'c-groc', 'c-food', 'c-food', 'c-food', 'c-petrol', 'c-transport', 'c-shop'])
      add(d(1 + Math.floor(rand() * 28)), pick(merchants[cat]), money(...ranges[cat]), cat)
    }
  })
  return rows
}

// December so far. Expenses (not counting the RM 500 transfer to ASB) come to RM 923.05.
function december(): Row[] {
  const rows: Row[] = []
  const add = (day: number, description: string, amount: number, category_id: string | null, type = 'expense', extra: Row = {}) => {
    const date = `2026-12-${String(day).padStart(2, '0')}`
    rows.push({
      id: `d${rows.length}`, date, description, amount, type, category_id, source: 'manual', import_hash: null,
      account_id: 'a-maybank', to_account_id: null, goal_id: null, created_at: `${date}T09:00:00Z`, ...extra,
    })
  }
  add(1, 'December salary', 5200, 'c-salary', 'income')
  add(2, 'TNB electricity', 168.4, 'c-bills')
  add(3, 'Jaya Grocer', 142.6, 'c-groc')
  add(4, 'Nasi lemak', 9.5, 'c-food', 'expense', { account_id: 'a-tng' })
  add(5, 'Petronas', 80, 'c-petrol', 'expense', { account_id: 'a-visa' })
  add(6, 'Uniqlo', 199.9, 'c-shop', 'expense', { account_id: 'a-visa' })
  add(7, 'GrabFood', 32.4, 'c-food')
  add(8, 'Unifi fibre', 129, 'c-bills')
  add(9, 'Lotus’s', 87.25, 'c-groc')
  add(10, 'Mamak', 14, 'c-food', 'expense', { account_id: 'a-tng' })
  add(10, 'Cash withdrawal', 60, null)
  add(2, 'To ASB', 500, 'c-savings', 'expense', { to_account_id: 'a-asb', goal_id: 'g1' })
  return rows
}

export const DECEMBER_EXPENSES = 'RM 923.05'
export const DECEMBER_INCOME = 'RM 5,200.00'

// A fresh copy each time, so one test's changes never leak into another
export function sampleData(): Tables {
  const budgets = ['2026-11-01', '2026-12-01'].flatMap((month) =>
    [
      ['c-food', 500],
      ['c-groc', 600],
      ['c-shop', 400],
      ['c-petrol', 300],
      ['c-transport', 150],
    ].map(([category_id, limit_amount]) => ({ id: `b-${category_id}-${month}`, category_id, month, limit_amount })),
  )
  return structuredClone({
    categories,
    transactions: [...december(), ...sixMonths()],
    budgets,
    accounts: [
      { id: 'a-maybank', name: 'Maybank', type: 'bank', opening_balance: 4200, opening_date: '2026-12-01', color: null, archived: false },
      { id: 'a-tng', name: 'Touch ’n Go', type: 'ewallet', opening_balance: 85, opening_date: '2026-12-01', color: null, archived: false },
      { id: 'a-asb', name: 'ASB', type: 'savings', opening_balance: 9600, opening_date: '2026-12-01', color: null, archived: false },
      { id: 'a-visa', name: 'Maybank Visa', type: 'credit_card', opening_balance: -640, opening_date: '2026-12-01', color: null, archived: false },
    ],
    savings_goals: [
      { id: 'g1', name: 'Emergency fund', target_amount: 24000, current_amount: 9600, target_date: '2027-12-31' },
      { id: 'g2', name: 'New laptop', target_amount: 4500, current_amount: 4200, target_date: '2027-01-31' },
      { id: 'g3', name: 'Raya trip', target_amount: 3000, current_amount: 1150, target_date: '2027-03-15' },
    ],
    category_rules: [
      ['PETRONAS', 'c-petrol'], ['SHELL', 'c-petrol'], ['JAYA GROCER', 'c-groc'], ['LOTUS', 'c-groc'],
      ['GRABFOOD', 'c-food', 10], ['KFC', 'c-food'], ['TNB', 'c-bills'], ['UNIFI', 'c-bills'],
      ['GRAB', 'c-transport', 1], ['SHOPEE', 'c-shop'],
    ].map(([keyword, category_id, priority = 0], i) => ({ id: `r${i}`, keyword, category_id, priority })),
    recurring_transactions: [
      { id: 'rec-salary', description: 'Salary', amount: 5200, type: 'income', category_id: 'c-salary', day_of_month: 1, start_month: '2026-11-01', last_month: '2026-12-01', auto_add: true, active: true },
      { id: 'rec-unifi', description: 'Unifi fibre', amount: 129, type: 'expense', category_id: 'c-bills', day_of_month: 8, start_month: '2026-11-01', last_month: '2026-12-01', auto_add: true, active: true },
      { id: 'rec-rent', description: 'Rent', amount: 1200, type: 'expense', category_id: 'c-others', day_of_month: 28, start_month: '2026-11-01', last_month: '2026-11-01', auto_add: true, active: true },
    ],
  })
}
