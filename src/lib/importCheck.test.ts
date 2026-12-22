import { describe, expect, it } from 'vitest'
import { checkDuplicates, groupImports, type Existing, type ImportedRow } from './importCheck'
import { buildRows, guessMapping, readCsv, withImportHashes } from './importCsv'

const row = (line: number, hash: string, date = '2026-11-05', amount = 15.3, type: 'expense' | 'income' = 'expense') => ({ line, hash, date, amount, type })
const existing = (over: Partial<Existing>): Existing => ({ date: '2026-11-05', amount: 15.3, type: 'expense', description: 'Grab ride', import_hash: null, ...over })

describe('checkDuplicates', () => {
  it('marks a line imported before as an exact duplicate', () => {
    const checks = checkDuplicates([row(2, 'h1')], [existing({ import_hash: 'h1' })])
    expect(checks.get(2)).toEqual({ kind: 'exact' })
  })

  it('flags a possible duplicate added another way: same date, amount and direction', () => {
    const typed = existing({ description: 'Grab ride' })
    const checks = checkDuplicates([row(2, 'h1')], [typed])
    expect(checks.get(2)).toEqual({ kind: 'possible', match: typed })
  })

  it('needs the date, amount and direction all to match', () => {
    const checks = checkDuplicates(
      [row(2, 'a'), row(3, 'b'), row(4, 'c')],
      [existing({ date: '2026-11-06' }), existing({ amount: 15.31 }), existing({ type: 'income' })]
    )
    expect(checks.size).toBe(0)
  })

  it('lets each existing transaction explain only one line', () => {
    // two identical RM 15.30 rides in the file, one already typed in: only one is suspect
    const checks = checkDuplicates([row(2, 'a'), row(3, 'b')], [existing({})])
    expect(checks.get(2)?.kind).toBe('possible')
    expect(checks.has(3)).toBe(false)
  })

  it('does not count an exact duplicate again as a possible one', () => {
    const checks = checkDuplicates([row(2, 'h1'), row(3, 'h2')], [existing({ import_hash: 'h1' })])
    expect(checks.get(2)).toEqual({ kind: 'exact' })
    expect(checks.has(3)).toBe(false)
  })
})

describe('duplicates are per account', () => {
  // a line as the parser gives it, fingerprinted for an account (or none)
  const line = { line: 2, date: '2026-11-05', description: 'ATM WITHDRAWAL', amount: 100, type: 'expense' as const }
  const sha256 = async (text: string) =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const atm = (over: Partial<Existing>) => existing({ date: '2026-11-05', amount: 100, description: 'ATM WITHDRAWAL', ...over })

  it('keeps the fingerprint without an account exactly as before', async () => {
    const [r] = await withImportHashes([line])
    expect(r.hash).toBe(await sha256('2026-11-05|100.00|expense|atm withdrawal|1'))
    expect(r.legacyHash).toBe(r.hash)
  })

  it('gives the same line a different fingerprint in each account', async () => {
    const [a] = await withImportHashes([line], 'acc-a')
    const [b] = await withImportHashes([line], 'acc-b')
    expect(a.hash).not.toBe(b.hash)
    expect(a.legacyHash).toBe(b.legacyHash)
  })

  it('imports the same line from another account’s statement as new', async () => {
    const [b] = await withImportHashes([line], 'acc-b')
    const [inA] = await withImportHashes([line], 'acc-a')
    // in account A already, with today's fingerprint or the one saved before accounts counted
    for (const hash of [inA.hash, inA.legacyHash]) {
      expect(checkDuplicates([b], [atm({ import_hash: hash, account_id: 'acc-a' })], 'acc-b').size).toBe(0)
    }
  })

  it('still recognises a statement imported before accounts were in the fingerprint', async () => {
    const [r] = await withImportHashes([line], 'acc-a')
    // saved back then into this account, or into no account
    expect(checkDuplicates([r], [atm({ import_hash: r.legacyHash, account_id: 'acc-a' })], 'acc-a').get(2)).toEqual({ kind: 'exact' })
    expect(checkDuplicates([r], [atm({ import_hash: r.legacyHash, account_id: null })], 'acc-a').get(2)).toEqual({ kind: 'exact' })
  })

  it('only flags a possible duplicate in the same account, or one with no account', async () => {
    const [r] = await withImportHashes([line], 'acc-a')
    const typedInB = atm({ account_id: 'acc-b' })
    const typedNoAccount = atm({ account_id: null })
    expect(checkDuplicates([r], [typedInB], 'acc-a').size).toBe(0)
    expect(checkDuplicates([r], [typedNoAccount], 'acc-a').get(2)).toEqual({ kind: 'possible', match: typedNoAccount })
    // importing without an account: any account's transaction may be the same one, as before
    const [none] = await withImportHashes([line])
    expect(checkDuplicates([none], [typedInB]).get(2)).toEqual({ kind: 'possible', match: typedInB })
  })

  it('without an account, finds a line imported into any account', async () => {
    const [inA] = await withImportHashes([line], 'acc-a')
    const [none] = await withImportHashes([line])
    const saved = atm({ import_hash: inA.hash, account_id: 'acc-a' })
    expect(checkDuplicates([{ ...none, accountHashes: [inA.hash] }], [saved]).get(2)).toEqual({ kind: 'exact' })
  })
})

describe('groupImports', () => {
  const imported = (source: string, created_at: string, date: string, amount: number, type: 'income' | 'expense' = 'expense'): ImportedRow => ({
    source,
    created_at,
    date,
    amount,
    type,
  })

  it('groups rows saved together into one import, newest import first', () => {
    const batches = groupImports([
      imported('maybank', '2026-11-01T10:00:00.100Z', '2026-10-03', 12.1),
      imported('maybank', '2026-11-01T10:00:00.100Z', '2026-10-30', 5200, 'income'),
      imported('maybank', '2026-11-01T10:00:01.400Z', '2026-10-15', 7.9), // second batch of 500, a moment later
      imported('tng', '2026-11-20T08:30:00Z', '2026-11-10', 15.3),
    ])
    expect(batches.map((b) => [b.source, b.count])).toEqual([
      ['tng', 1],
      ['maybank', 3],
    ])
    expect(batches[1]).toMatchObject({ from: '2026-10-03', to: '2026-10-30', income: 5200, expenses: 20, firstCreated: '2026-11-01T10:00:00.100Z', lastCreated: '2026-11-01T10:00:01.400Z' })
  })

  it('splits two imports from the same bank made at different times', () => {
    const batches = groupImports([
      imported('cimb', '2026-10-01T09:00:00Z', '2026-09-10', 1),
      imported('cimb', '2026-11-01T09:00:00Z', '2026-10-10', 1),
    ])
    expect(batches).toHaveLength(2)
  })

  it('is empty without imports', () => {
    expect(groupImports([])).toEqual([])
  })

  const batch = (id: string | null, created_at: string, date: string, amount: number): ImportedRow => ({
    ...imported('maybank', created_at, date, amount),
    import_batch_id: id,
  })

  it('keeps two statements from the same bank apart by their batch id, even a minute apart', () => {
    // statement A at 10:00 and statement B at 10:01: the time rule alone would make them one import
    const batches = groupImports([
      batch('a', '2026-12-01T10:00:00Z', '2026-10-05', 10),
      batch('a', '2026-12-01T10:00:01Z', '2026-10-20', 20),
      batch('b', '2026-12-01T10:01:00Z', '2026-11-05', 30),
    ])
    expect(batches.map((b) => [b.batchId, b.count, b.expenses])).toEqual([
      ['b', 1, 30],
      ['a', 2, 30],
    ])
    expect(batches[1]).toMatchObject({ from: '2026-10-05', to: '2026-10-20', importedAt: '2026-12-01T10:00:00Z' })
  })

  it('groups an older import without an id by time, apart from a newer one with an id', () => {
    const batches = groupImports([
      batch(null, '2026-12-01T10:00:00Z', '2026-10-05', 10),
      batch('new', '2026-12-01T10:00:30Z', '2026-11-05', 30),
      batch(null, '2026-12-01T10:00:01Z', '2026-10-06', 5),
    ])
    expect(batches.map((b) => [b.batchId, b.count])).toEqual([
      ['new', 1],
      [null, 2],
    ])
  })
})

describe('buildRows: lines that are skipped say why', () => {
  const csv = [
    'Date,Description,Amount',
    '01/11/2026,Opening balance,',
    '02/11/2026,GRAB RIDE,-15.30',
    ',Coffee,-8.00',
    '31/02/2026,Typo date,-5.00',
    '03/11/2026,Odd amount,abc',
    '04/11/2026,No amount,',
    '05/11/2026,Zero,0.00',
    'Total,,-28.30',
  ].join('\n')
  const sheet = readCsv(csv)!
  const { rows, skipped } = buildRows(sheet, guessMapping(sheet))
  const reasons = Object.fromEntries(skipped.map((s) => [s.line, s.reason]))

  it('reads the good line', () => {
    expect(rows).toEqual([{ line: 3, date: '2026-11-02', description: 'GRAB RIDE', amount: 15.3, type: 'expense' }])
  })

  it('explains each skipped line', () => {
    expect(reasons).toEqual({
      2: 'A balance or total line, not a transaction',
      4: 'No date',
      5: '“31/02/2026” isn’t a date Monetra can read',
      6: '“abc” isn’t an amount Monetra can read',
      7: 'No amount',
      8: 'The amount is 0',
      9: 'A balance or total line, not a transaction',
    })
  })

  it('keeps what could be read, so the line can be fixed', () => {
    const coffee = skipped.find((s) => s.line === 4)!
    expect(coffee).toMatchObject({ date: '', description: 'Coffee', amount: 8, type: 'expense', summary: false })
    expect(skipped.find((s) => s.line === 9)?.summary).toBe(true)
  })
})
