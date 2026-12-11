import Papa from 'papaparse'
import { format, parseISO } from 'date-fns'
import { supabase } from './supabase'
import { fetchAll } from './fetchAll'
import { linkedAmounts, withLinked } from './goalLinks'
import type { Category, SavingsGoal, Transaction, TransactionType } from './types'
import { applySearch, type SearchFilters } from './search'

// CSV exports for backups and spreadsheets. Fetches every row (in pages), not just what's on screen.

const today = () => format(new Date(), 'yyyy-MM-dd')

type Row = Record<string, string | number>

// Reads a whole table in pages of 1,000 (Supabase caps a single response). Sorted by id last, so
// rows with the same date or name can't be skipped or repeated between pages.
async function readTable<T>(
  table: string,
  columns: string,
  apply: (q: ReturnType<ReturnType<typeof supabase.from>['select']>) => typeof q = (q) => q
): Promise<T[]> {
  const { data, error } = await fetchAll<T>((first, last) => apply(supabase.from(table).select(columns)).order('id').range(first, last))
  if (error) throw new Error(error.message)
  return data
}

export type SaveResult = { saved: boolean; filename: string; rows: number }

// Phones get the share sheet (Save to Files, AirDrop, email…); computers get a normal download
async function saveCsv(filename: string, rows: Row[]): Promise<SaveResult> {
  // escapeFormulae stops a description like "=HYPERLINK(…)" running as a spreadsheet formula;
  // the BOM makes Excel read the file as UTF-8 (for ’ and ·)
  const csv = '﻿' + Papa.unparse(rows, { escapeFormulae: true })
  const file = new File([csv], filename, { type: 'text/csv' })

  const phone = window.matchMedia('(pointer: coarse)').matches
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return { saved: true, filename, rows: rows.length }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { saved: false, filename, rows: rows.length }
      // sharing not allowed here: fall through to a download
    }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return { saved: true, filename, rows: rows.length }
}

const typeLabel = (t: TransactionType) => (t === 'income' ? 'Income' : 'Expense')
const money = (n: number | string) => Math.round(Number(n) * 100) / 100

// ---------- transactions ----------

export type TransactionFilter = Partial<SearchFilters>

type TxRow = { date: string; description: string; amount: number; type: TransactionType; category_id: string | null; source: string | null }

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Manual',
  recurring: 'Recurring',
  maybank: 'Import: Maybank',
  cimb: 'Import: CIMB',
  tng: 'Import: Touch ’n Go',
  generic: 'Import: CSV',
}

export async function exportTransactions(filter: TransactionFilter, categories: Category[], filename: string) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  // same filters as the list on screen, so the file holds exactly what was found
  const rows = await readTable<TxRow>('transactions', 'date, description, amount, type, category_id, source', (q) =>
    applySearch(q, filter).order('date', { ascending: false }).order('created_at', { ascending: false })
  )
  return saveCsv(
    filename,
    rows.map((t) => ({
      Date: t.date,
      Description: t.description,
      Category: (t.category_id && names.get(t.category_id)) || 'Uncategorized',
      Type: typeLabel(t.type),
      'Amount (RM)': money(t.amount),
      // negative for spending, handy for SUM() in a spreadsheet; Monetra's importer reads this column too
      'Signed amount (RM)': t.type === 'income' ? money(t.amount) : -money(t.amount),
      Source: SOURCE_LABELS[t.source ?? 'manual'] ?? t.source ?? 'Manual',
    }))
  )
}

export const transactionsFilename = (label: string) => `monetra-transactions-${label}.csv`

// ---------- everything else, for the Account page ----------

export async function exportBudgets(categories: Category[]) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const rows = await readTable<{ month: string; category_id: string; limit_amount: number }>(
    'budgets',
    'month, category_id, limit_amount',
    (q) => q.order('month', { ascending: false })
  )
  return saveCsv(
    `monetra-budgets-${today()}.csv`,
    rows.map((b) => ({
      Month: format(parseISO(b.month), 'yyyy-MM'),
      Category: names.get(b.category_id) ?? 'Deleted category',
      'Monthly limit (RM)': money(b.limit_amount),
    }))
  )
}

// As the Goals page shows them: deleted goals left out, and "Saved" including money from linked
// transfers (only the part typed by hand is stored in the goal itself)
export async function exportGoals() {
  // '*' so this works before and after the migration that adds deleted_at
  const stored = await readTable<SavingsGoal>('savings_goals', '*', (q) => q.order('name'))
  const links = await fetchAll<Pick<Transaction, 'goal_id' | 'amount' | 'type'>>((first, last) =>
    supabase.from('transactions').select('goal_id, amount, type').not('goal_id', 'is', null).order('id').range(first, last)
  )
  // before the goal-links migration there's no goal_id column, so nothing is linked
  if (links.error && !(links.error.code === '42703' && /goal_id/.test(links.error.message))) throw new Error(links.error.message)
  const rows = withLinked(
    stored.filter((g) => !g.deleted_at).map((g) => ({ ...g, target_amount: Number(g.target_amount), current_amount: Number(g.current_amount) })),
    linkedAmounts(links.data)
  )
  return saveCsv(
    `monetra-savings-goals-${today()}.csv`,
    rows.map((g) => ({
      Goal: g.name,
      'Target (RM)': money(g.target_amount),
      'Saved (RM)': money(g.current_amount),
      'Target date': g.target_date ?? '',
    }))
  )
}

export async function exportRecurring(categories: Category[]) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const rows = await readTable<{
    description: string
    amount: number
    type: TransactionType
    category_id: string | null
    day_of_month: number
    start_month: string
    auto_add: boolean
    active: boolean
  }>('recurring_transactions', 'description, amount, type, category_id, day_of_month, start_month, auto_add, active', (q) =>
    q.order('day_of_month')
  )
  return saveCsv(
    `monetra-recurring-${today()}.csv`,
    rows.map((r) => ({
      Description: r.description,
      Type: typeLabel(r.type),
      Category: (r.category_id && names.get(r.category_id)) || 'Uncategorized',
      'Amount (RM)': money(r.amount),
      'Day of month': r.day_of_month,
      'When due': r.auto_add ? 'Add automatically' : 'Ask first',
      Status: r.active ? 'Active' : 'Paused',
      'Started (month)': format(parseISO(r.start_month), 'yyyy-MM'),
    }))
  )
}

export async function exportCategories(categories: Category[]) {
  const rules = await readTable<{ keyword: string; category_id: string; priority: number }>(
    'category_rules',
    'keyword, category_id, priority',
    (q) => q.order('keyword')
  )
  return saveCsv(
    `monetra-categories-${today()}.csv`,
    categories.map((c) => ({
      Category: c.name,
      Type: typeLabel(c.type),
      Colour: c.color ?? '',
      'Auto-categorize keywords': rules
        .filter((r) => r.category_id === c.id)
        .map((r) => (r.priority > 0 ? `${r.keyword} (first)` : r.keyword))
        .join('; '),
    }))
  )
}
