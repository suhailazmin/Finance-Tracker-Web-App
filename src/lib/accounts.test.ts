import { describe, expect, it } from 'vitest'
import { balanceDate, balancesOf, netWorthOf } from './accounts'
import { flowOf, totalsOf } from './totals'
import type { Account } from './types'

const account = (id: string, type: Account['type'], opening_balance: number, opening_date = '2026-11-01'): Account => ({
  id,
  name: id,
  type,
  opening_balance,
  opening_date,
  color: null,
  archived: false,
})
const accounts = [account('maybank', 'bank', 3000), account('card', 'credit_card', -500), account('asb', 'savings', 10000), account('tng', 'ewallet', 50)]

const move = (amount: number, over: { type?: 'income' | 'expense'; account_id?: string | null; to_account_id?: string | null; date?: string }) => ({
  type: 'expense' as const,
  amount,
  date: '2026-11-10',
  account_id: null,
  to_account_id: null,
  ...over,
})

describe('balancesOf', () => {
  it('adds income and takes off spending, per account', () => {
    const b = balancesOf(accounts, [
      move(5200, { type: 'income', account_id: 'maybank' }),
      move(80, { account_id: 'maybank' }),
      move(12.5, { account_id: 'tng' }),
    ])
    expect(b.get('maybank')).toBe(8120)
    expect(b.get('tng')).toBe(37.5)
    expect(b.get('asb')).toBe(10000)
  })

  it('moves money between accounts with a transfer', () => {
    const b = balancesOf(accounts, [move(500, { account_id: 'maybank', to_account_id: 'asb' })])
    expect(b.get('maybank')).toBe(2500)
    expect(b.get('asb')).toBe(10500)
  })

  it('tracks a credit card as money owed: purchases add to it, paying the bill brings it back', () => {
    const b = balancesOf(accounts, [move(268.7, { account_id: 'card' }), move(768.7, { account_id: 'maybank', to_account_id: 'card' })])
    expect(b.get('card')).toBe(0)
    expect(b.get('maybank')).toBe(2231.3)
  })

  it('ignores transactions from before the opening balance date, and untagged ones', () => {
    const b = balancesOf(accounts, [move(100, { account_id: 'maybank', date: '2026-10-31' }), move(100, {})])
    expect(b.get('maybank')).toBe(3000)
  })

  it('counts each side of a transfer from its own opening date', () => {
    const later = [account('maybank', 'bank', 0, '2026-11-01'), account('asb', 'savings', 0, '2026-11-15')]
    const b = balancesOf(later, [move(200, { account_id: 'maybank', to_account_id: 'asb', date: '2026-11-10' })])
    expect(b.get('maybank')).toBe(-200)
    expect(b.get('asb')).toBe(0) // its opening balance already included this
  })

  it('keeps sums exact in sen', () => {
    const b = balancesOf([account('a', 'bank', 50)], [move(5, { account_id: 'a' }), move(29.01, { account_id: 'a' }), move(15.99, { account_id: 'a' })])
    expect(b.get('a')).toBe(0)
  })
})

describe('netWorthOf', () => {
  it('is everything you have minus what you owe, leaving out archived accounts', () => {
    const balances = new Map([['maybank', 3000], ['card', -500], ['asb', 10000], ['old', 999]])
    const list = [...accounts, { ...account('old', 'bank', 999), archived: true }]
    expect(netWorthOf(list, balances)).toEqual({ assets: 13000, owed: 500, netWorth: 12500 })
  })
})

describe('transfers between accounts in totals', () => {
  it('are neither spending nor income, whatever their category', () => {
    const kinds = new Map()
    const t = { type: 'expense' as const, category_id: null, amount: 500, to_account_id: 'asb' }
    expect(flowOf(t, kinds)).toBe('transfer-out')
    expect(totalsOf([t, { type: 'expense', category_id: null, amount: 80 }], kinds)).toMatchObject({ expenses: 80, transfersOut: 500 })
  })
})

describe('balanceDate', () => {
  const today = '2026-12-07'
  const maybank = account('maybank', 'bank', 148.56, '2026-12-02')

  it('uses today for a new account, unless a date is picked', () => {
    expect(balanceDate(undefined, 500, null, today)).toBe(today)
    expect(balanceDate(undefined, 500, '2026-12-01', today)).toBe('2026-12-01')
  })

  it('keeps the old date while the balance is unchanged', () => {
    expect(balanceDate(maybank, 148.56, null, today)).toBe('2026-12-02')
  })

  it('moves to today when the balance changes, and back when it is put back', () => {
    expect(balanceDate(maybank, 385.9, null, today)).toBe(today)
    expect(balanceDate(maybank, 148.56, null, today)).toBe('2026-12-02')
  })

  it('treats a sign change (overdrawn, or a card owed) as a new balance', () => {
    expect(balanceDate(maybank, -148.56, null, today)).toBe(today)
  })

  it('lets a picked date win', () => {
    expect(balanceDate(maybank, 385.9, '2026-12-05', today)).toBe('2026-12-05')
    expect(balanceDate(maybank, 148.56, '2026-12-05', today)).toBe('2026-12-05')
  })

  it('compares to the sen, so a balance stored as text still matches', () => {
    const fromDb = { ...maybank, opening_balance: '148.56' as unknown as number }
    expect(balanceDate(fromDb, 148.56, null, today)).toBe('2026-12-02')
  })
})
