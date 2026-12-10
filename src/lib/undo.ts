import { toast } from 'sonner'
import { supabase } from './supabase'
import { refreshAll } from './refresh'
import { friendlyError } from './errors'

export type Table = 'transactions' | 'budgets' | 'savings_goals' | 'category_rules' | 'recurring_transactions' | 'accounts'

// long enough to read which item it was and reach the button
export const UNDO_MS = 10_000

// Deletes straight away and shows "<message> · Undo" for a few seconds.
// The delete returns the full row, so Undo puts back exactly what was there
// (same id, created_at and import_hash, so duplicate protection keeps working).
export async function deleteWithUndo(table: Table, id: string, message: string, detail?: string): Promise<string | undefined> {
  const { data, error } = await supabase.from(table).delete().eq('id', id).select()
  if (error) {
    const text = friendlyError(error)
    toast.error('Couldn’t delete', { description: text })
    return text
  }
  const rows = data ?? []
  toast(message, {
    description: detail,
    duration: UNDO_MS,
    action: { label: 'Undo', onClick: () => void restoreRows(table, rows) },
  })
  return undefined
}

// Goals and accounts are hidden rather than deleted (supabase/migrations/20261210_soft_delete_goals_accounts.sql):
// transactions and recurring items keep pointing at them, so Undo only has to unhide one row and
// everything comes back as it was. Before that migration there's no deleted_at column, so this
// falls back to a real delete.
export type Hideable = 'savings_goals' | 'accounts'

export const isMissingDeletedAt = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === 'PGRST204' || error.code === '42703') && /deleted_at/.test(error.message ?? '')

// Deleted ones renamed "Maybank (deleted)", for showing what an old transaction used
export const named = <T extends { name: string; deleted_at?: string | null }>(rows: T[]): T[] =>
  rows.map((r) => (r.deleted_at ? { ...r, name: `${r.name} (deleted)` } : r))

// The choices for one item's form: the ones you can pick, plus whatever it already uses (archived
// or deleted), so saving it doesn't silently drop that link
export const choicesFor = <T extends { id: string; deleted_at?: string | null; archived?: boolean }>(rows: T[], current?: string | null): T[] =>
  rows.filter((r) => (!r.deleted_at && !r.archived) || r.id === current)

export async function hideWithUndo(table: Hideable, id: string, message: string, detail?: string): Promise<string | undefined> {
  const { error } = await supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq('id', id)
  if (isMissingDeletedAt(error)) return deleteWithUndo(table, id, message, detail)
  if (error) {
    const text = friendlyError(error)
    toast.error('Couldn’t delete', { description: text })
    return text
  }
  toast(message, {
    description: detail,
    duration: UNDO_MS,
    action: { label: 'Undo', onClick: () => void unhide(table, id) },
  })
  return undefined
}

export async function unhide(table: Hideable, id: string) {
  const { error } = await supabase.from(table).update({ deleted_at: null }).eq('id', id)
  if (error) {
    // e.g. an account added since with the same name
    toast.error('Couldn’t undo', { description: friendlyError(error) })
    return
  }
  toast.success('Restored')
  await refreshAll()
}

// Puts deleted rows back exactly as they were (same ids, created_at and import_hash)
export async function restoreRows(table: Table, rows: object[]) {
  if (rows.length === 0) return
  const { error } = await supabase.from(table).insert(rows)
  if (error) {
    toast.error('Couldn’t undo', { description: friendlyError(error) })
    return
  }
  toast.success('Restored')
  await refreshAll() // every page showing this data reloads it
}
