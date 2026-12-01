import { describe, expect, it } from 'vitest'
import { readBody, toScanResult, type Reading } from '../../api/scan-receipt.ts'
import { fitWithin } from './receiptScan'

const categories = [
  { id: 'c-food', name: 'Food & Drinks' },
  { id: 'c-groc', name: 'Groceries' },
]
const reading = (over: Partial<Reading> = {}): Reading => ({
  is_receipt: true,
  total: 23.45,
  currency: 'MYR',
  date: '2026-11-28',
  merchant: '99 Speedmart',
  category: 'Groceries',
  ...over,
})
const TODAY = '2026-12-01'

describe('toScanResult', () => {
  it('turns a clean reading into form values', () => {
    expect(toScanResult(reading(), categories, TODAY)).toEqual({
      amount: '23.45',
      currency: 'MYR',
      date: '2026-11-28',
      merchant: '99 Speedmart',
      category_id: 'c-groc',
    })
  })

  it('rounds the total to sen and drops totals that are not usable', () => {
    expect(toScanResult(reading({ total: 12.5 }), categories, TODAY).amount).toBe('12.50')
    expect(toScanResult(reading({ total: 7.005 }), categories, TODAY).amount).toBe('7.01')
    expect(toScanResult(reading({ total: 0 }), categories, TODAY).amount).toBe('')
    expect(toScanResult(reading({ total: -5 }), categories, TODAY).amount).toBe('')
    expect(toScanResult(reading({ total: null }), categories, TODAY).amount).toBe('')
  })

  it('treats RM and a missing currency as MYR', () => {
    expect(toScanResult(reading({ currency: 'rm' }), categories, TODAY).currency).toBe('MYR')
    expect(toScanResult(reading({ currency: null }), categories, TODAY).currency).toBe('MYR')
    expect(toScanResult(reading({ currency: 'sgd' }), categories, TODAY).currency).toBe('SGD')
  })

  it('keeps only real, recent, non-future dates', () => {
    const dateOf = (date: string | null) => toScanResult(reading({ date }), categories, TODAY).date
    expect(dateOf('2026-12-02')).toBe('2026-12-02') // a day's grace for time zones
    expect(dateOf('2026-12-05')).toBeNull()
    expect(dateOf('2026-02-30')).toBeNull()
    expect(dateOf('28/11/2026')).toBeNull()
    expect(dateOf('2019-01-01')).toBeNull()
    expect(dateOf(null)).toBeNull()
  })

  it('matches the category by name, ignoring case, and never invents one', () => {
    expect(toScanResult(reading({ category: 'food & drinks' }), categories, TODAY).category_id).toBe('c-food')
    expect(toScanResult(reading({ category: 'Shopping' }), categories, TODAY).category_id).toBeNull()
    expect(toScanResult(reading({ category: null }), categories, TODAY).category_id).toBeNull()
  })

  it('tidies the merchant name', () => {
    expect(toScanResult(reading({ merchant: '  Kedai   Runcit\nAh Seng ' }), categories, TODAY).merchant).toBe('Kedai Runcit Ah Seng')
    expect(toScanResult(reading({ merchant: null }), categories, TODAY).merchant).toBe('')
  })
})

describe('readBody', () => {
  const image = 'A'.repeat(200)
  it('accepts a photo with categories', () => {
    const body = readBody({ image, mediaType: 'image/jpeg', categories: [{ id: 'c1', name: ' Food ' }, { id: 2, name: 'x' }], today: TODAY })
    expect(body).toEqual({ image, mediaType: 'image/jpeg', categories: [{ id: 'c1', name: 'Food' }], today: TODAY })
  })

  it('explains what is wrong with a bad request', () => {
    expect(readBody(null)).toBe('Send the photo as JSON.')
    expect(readBody({ mediaType: 'image/jpeg' })).toBe('No photo was sent.')
    expect(readBody({ image: 'A'.repeat(4_000_001), mediaType: 'image/jpeg' })).toMatch(/too large/)
    expect(readBody({ image: `${image}<script>`, mediaType: 'image/jpeg' })).toMatch(/sent correctly/)
    expect(readBody({ image, mediaType: 'image/gif' })).toMatch(/JPEG, PNG or WebP/)
  })
})

describe('fitWithin', () => {
  it('scales the long side down to the limit and never up', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1568, height: 1176 })
    expect(fitWithin(1000, 4000)).toEqual({ width: 392, height: 1568 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
