import { afterEach, describe, expect, it } from 'vitest'
import { countUpValue, easeOut, isJustAdded, markJustAdded, resetMotionState } from './motion'

describe('countUpValue', () => {
  it('starts at the old value and ends exactly on the new one', () => {
    expect(countUpValue(0, 385.9, 0, 900)).toBe(0)
    expect(countUpValue(0, 385.9, 900, 900)).toBe(385.9)
    expect(countUpValue(0, 385.9, 5000, 900)).toBe(385.9)
  })

  it('eases out: more than half way at the half-way point', () => {
    const mid = countUpValue(0, 100, 450, 900)
    expect(mid).toBeGreaterThan(50)
    expect(mid).toBeLessThan(100)
  })

  it('counts down too, and jumps straight there with no duration', () => {
    expect(countUpValue(200, 100, 450, 900)).toBeLessThan(150)
    expect(countUpValue(200, 100, 0, 0)).toBe(100)
  })

  it('keeps the easing inside 0–1', () => {
    expect(easeOut(-1)).toBe(0)
    expect(easeOut(2)).toBe(1)
  })
})

describe('isJustAdded', () => {
  afterEach(resetMotionState)
  const nasiLemak = { type: 'expense', amount: 12.5, date: '2026-12-07', description: 'Nasi lemak' }

  it('lights up the row matching what was just added', () => {
    markJustAdded(nasiLemak, 1_000)
    // as it comes back from the database: amount as text, description untouched
    expect(isJustAdded({ ...nasiLemak, amount: '12.50' }, 2_000)).toBe(true)
  })

  it('leaves other rows alone, e.g. last month after switching month', () => {
    markJustAdded(nasiLemak, 1_000)
    expect(isJustAdded({ ...nasiLemak, date: '2026-11-07' }, 2_000)).toBe(false)
    expect(isJustAdded({ ...nasiLemak, amount: 13 }, 2_000)).toBe(false)
    expect(isJustAdded({ ...nasiLemak, type: 'income' }, 2_000)).toBe(false)
  })

  it('stops after a few seconds, and does nothing before any add', () => {
    expect(isJustAdded(nasiLemak, 1_000)).toBe(false)
    markJustAdded(nasiLemak, 1_000)
    expect(isJustAdded(nasiLemak, 10_000)).toBe(false)
  })
})
