import { beforeEach, describe, expect, it, vi } from 'vitest'

// Deleting a goal or account hides it (deleted_at) and Undo unhides it, so nothing that pointed at
// it has to be relinked. A fake table records every call; `missingColumn` stands in for a database
// that hasn't had the soft-delete migration yet.

type Row = { id: string; name: string; deleted_at: string | null }

const db = vi.hoisted(() => ({
  rows: [] as Row[],
  calls: [] as string[],
  missingColumn: false,
  failUpdate: null as null | { code: string; message: string },
}))

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('./refresh', () => ({ refreshAll: vi.fn(async () => {}) }))
vi.mock('./supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (patch: { deleted_at: string | null }) => ({
        eq: async (_col: string, id: string) => {
          db.calls.push(`${table}.update ${patch.deleted_at ? 'hide' : 'unhide'} ${id}`)
          if (db.missingColumn) return { error: { code: 'PGRST204', message: `Could not find the 'deleted_at' column of '${table}' in the schema cache` } }
          if (db.failUpdate) return { error: db.failUpdate }
          for (const r of db.rows) if (r.id === id) r.deleted_at = patch.deleted_at
          return { error: null }
        },
      }),
      delete: () => ({
        eq: (_col: string, id: string) => ({
          select: async () => {
            db.calls.push(`${table}.delete ${id}`)
            const gone = db.rows.filter((r) => r.id === id)
            db.rows = db.rows.filter((r) => r.id !== id)
            return { data: gone, error: null }
          },
        }),
      }),
      insert: async (rows: Row[]) => {
        db.calls.push(`${table}.insert ${rows.map((r) => r.id).join(',')}`)
        db.rows.push(...rows)
        return { error: null }
      },
    }),
  },
}))

const { hideWithUndo, named, choicesFor } = await import('./undo')
const { refreshAll } = await import('./refresh')

// the Undo button of the last toast
const pressUndo = async () => {
  const options = toast.mock.calls.at(-1)?.[1] as { action: { onClick: () => void } }
  options.action.onClick()
  await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
}

beforeEach(() => {
  db.rows = [{ id: 'g1', name: 'Emergency fund', deleted_at: null }]
  db.calls = []
  db.missingColumn = false
  db.failUpdate = null
  vi.clearAllMocks()
})

describe('hideWithUndo', () => {
  it('hides instead of deleting, and Undo unhides the same row', async () => {
    expect(await hideWithUndo('savings_goals', 'g1', 'Goal deleted')).toBeUndefined()
    expect(db.rows).toHaveLength(1)
    expect(db.rows[0].deleted_at).not.toBeNull()
    expect(toast).toHaveBeenCalledWith('Goal deleted', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }))

    await pressUndo()
    expect(db.rows[0].deleted_at).toBeNull()
    expect(db.calls).toEqual(['savings_goals.update hide g1', 'savings_goals.update unhide g1'])
    expect(refreshAll).toHaveBeenCalled()
  })

  it('falls back to a real delete (and re-insert on Undo) before the migration', async () => {
    db.missingColumn = true
    expect(await hideWithUndo('accounts', 'g1', 'Deleted “Maybank”')).toBeUndefined()
    expect(db.rows).toHaveLength(0)
    await pressUndo()
    expect(db.calls).toEqual(['accounts.update hide g1', 'accounts.delete g1', 'accounts.insert g1'])
    expect(db.rows).toHaveLength(1)
  })

  it('reports a failed delete and keeps the row', async () => {
    db.failUpdate = { code: '42501', message: 'permission denied' }
    expect(await hideWithUndo('accounts', 'g1', 'Deleted')).toBeTruthy()
    expect(toast.error).toHaveBeenCalledWith('Couldn’t delete', expect.anything())
    expect(db.rows[0].deleted_at).toBeNull()
    expect(toast).not.toHaveBeenCalled()
  })

  it('says so when Undo is refused, e.g. a new account took the name meanwhile', async () => {
    await hideWithUndo('accounts', 'g1', 'Deleted')
    db.failUpdate = { code: '23505', message: 'duplicate key value violates unique constraint "accounts_user_id_name_live_key"' }
    const options = toast.mock.calls.at(-1)?.[1] as { action: { onClick: () => void } }
    options.action.onClick()
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Couldn’t undo', expect.anything()))
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('named and choicesFor', () => {
  const rows = [
    { id: 'a', name: 'Maybank', deleted_at: null, archived: false },
    { id: 'b', name: 'Old card', deleted_at: null, archived: true },
    { id: 'c', name: 'ASB', deleted_at: '2026-12-10T00:00:00Z', archived: false },
  ]

  it('labels deleted ones', () => {
    expect(named(rows).map((r) => r.name)).toEqual(['Maybank', 'Old card', 'ASB (deleted)'])
  })

  it('offers what you can pick, plus whatever the item already uses', () => {
    expect(choicesFor(rows).map((r) => r.id)).toEqual(['a'])
    expect(choicesFor(rows, 'c').map((r) => r.id)).toEqual(['a', 'c'])
    expect(choicesFor(rows, 'b').map((r) => r.id)).toEqual(['a', 'b'])
    // goals have no archived flag
    expect(choicesFor([{ id: 'g', deleted_at: null }]).map((r) => r.id)).toEqual(['g'])
  })
})
