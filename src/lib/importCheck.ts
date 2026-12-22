import { addRM } from './money'
import type { TransactionType } from './types'

// Checks for the import review, and grouping past imports into a history. No network here, so
// it can be tested.

// A transaction already in Monetra, as the duplicate check needs it. account_id is left out
// on a database without accounts.
export type Existing = {
  date: string
  amount: number
  type: TransactionType
  description: string
  import_hash: string | null
  account_id?: string | null
}

export type DuplicateCheck =
  | { kind: 'exact' } // this exact line was imported before
  | { kind: 'possible'; match: Existing } // same date, amount and direction already recorded some other way

// legacyHash: the fingerprint without the account (withImportHashes); the same as hash when no
// account was chosen. accountHashes: when importing without an account, the line's fingerprint in
// each account that has transactions on these dates, so a line imported into one is still found.
type Checkable = { line: number; hash: string; legacyHash?: string; accountHashes?: string[]; date: string; amount: number; type: TransactionType }

// For each row: imported before, maybe already added another way (typed in, another bank's file), or new.
// Each existing transaction can explain only one row, so two identical purchases on one day still
// leave the second one as new.
//
// accountId is the account being imported into. Only transactions in that account, or in no
// account (typed in without one, or imported before accounts), can be the same transaction; the
// same line in another account's statement is a purchase of its own. Without an account, any match
// counts, as before.
export function checkDuplicates(rows: Checkable[], existing: Existing[], accountId: string | null = null): Map<number, DuplicateCheck> {
  const result = new Map<number, DuplicateCheck>()
  const couldBeSame = (e: Existing) => !accountId || !e.account_id || e.account_id === accountId
  const byHash = new Map<string, Existing[]>()
  for (const e of existing) if (e.import_hash) byHash.set(e.import_hash, [...(byHash.get(e.import_hash) ?? []), e])
  // imported before: the same fingerprint (which includes the account), or the fingerprint saved
  // before accounts were part of it, on a transaction in this account or none
  const importedBefore = (row: Checkable) =>
    byHash.has(row.hash) ||
    (!!row.legacyHash && row.legacyHash !== row.hash && (byHash.get(row.legacyHash) ?? []).some(couldBeSame)) ||
    (!accountId && (row.accountHashes ?? []).some((h) => byHash.has(h)))
  const exactHashes = new Set<string>()
  for (const row of rows) {
    exactHashes.add(row.hash)
    if (row.legacyHash) exactHashes.add(row.legacyHash)
    if (!accountId) for (const h of row.accountHashes ?? []) exactHashes.add(h)
  }
  const key = (date: string, amount: number, type: string) => `${date}|${amount.toFixed(2)}|${type}`
  const unclaimed = new Map<string, Existing[]>()
  for (const e of existing) {
    if (!couldBeSame(e)) continue // another account's transaction: not this one
    if (e.import_hash && exactHashes.has(e.import_hash)) continue // that's an exact duplicate, not a candidate
    const k = key(e.date, e.amount, e.type)
    unclaimed.set(k, [...(unclaimed.get(k) ?? []), e])
  }
  for (const row of rows) {
    if (importedBefore(row)) {
      result.set(row.line, { kind: 'exact' })
      continue
    }
    const candidates = unclaimed.get(key(row.date, row.amount, row.type))
    const match = candidates?.shift()
    if (match) result.set(row.line, { kind: 'possible', match })
  }
  return result
}

// ---------- import history ----------

export const IMPORT_SOURCES = ['maybank', 'cimb', 'tng', 'generic'] as const

// The database doesn't have import_batch_id yet (supabase/migrations/20261221_import_batches.sql):
// imports still work, saved and grouped the older way
export const isMissingBatchColumn = (error: { code?: string; message?: string } | null) =>
  !!error && /import_batch_id/.test(error.message ?? '') && /column|schema cache|does not exist/i.test(error.message ?? '')

export type ImportedRow = {
  source: string
  created_at: string
  date: string
  amount: number
  type: TransactionType
  // the import that added it (supabase/migrations/20261221_import_batches.sql); null for imports
  // made before that, or while the database doesn't have the column yet
  import_batch_id?: string | null
}

export type ImportBatch = {
  source: string
  batchId: string | null // null: an older import, told apart from others by time only
  importedAt: string // the first row's created_at
  firstCreated: string // created_at range, for removing an older import
  lastCreated: string
  count: number
  from: string // statement dates covered
  to: string
  income: number
  expenses: number
}

// Older imports have no batch id. One import saved its rows within moments of each other, from one
// source, so rows from the same source more than this far apart belong to different imports. Two
// imports from one bank closer together than this can't be told apart.
const SAME_IMPORT_MS = 2 * 60 * 1000

function newBatch(r: ImportedRow, batchId: string | null): ImportBatch {
  return { source: r.source, batchId, importedAt: r.created_at, firstCreated: r.created_at, lastCreated: r.created_at, count: 0, from: r.date, to: r.date, income: 0, expenses: 0 }
}

function addRow(b: ImportBatch, r: ImportedRow) {
  if (r.created_at < b.firstCreated) b.firstCreated = b.importedAt = r.created_at
  if (r.created_at > b.lastCreated) b.lastCreated = r.created_at
  b.count++
  if (r.date < b.from) b.from = r.date
  if (r.date > b.to) b.to = r.date
  if (r.type === 'income') b.income = addRM(b.income, r.amount)
  else b.expenses = addRM(b.expenses, r.amount)
}

// Past imports, newest first. Rows with a batch id are grouped by it exactly; older rows without one
// are grouped by source and time, among themselves only.
export function groupImports(rows: ImportedRow[]): ImportBatch[] {
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const batches: ImportBatch[] = []
  const byId = new Map<string, ImportBatch>()
  let current: ImportBatch | null = null
  let lastTime = 0
  for (const r of sorted) {
    if (r.import_batch_id) {
      let b = byId.get(r.import_batch_id)
      if (!b) {
        b = newBatch(r, r.import_batch_id)
        byId.set(r.import_batch_id, b)
        batches.push(b)
      }
      addRow(b, r)
      continue
    }
    const t = Date.parse(r.created_at)
    if (!current || current.source !== r.source || t - lastTime > SAME_IMPORT_MS) {
      current = newBatch(r, null)
      batches.push(current)
    }
    lastTime = t
    addRow(current, r)
  }
  return batches.sort((a, b) => b.importedAt.localeCompare(a.importedAt))
}
