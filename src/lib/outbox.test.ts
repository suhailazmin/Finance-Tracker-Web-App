import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionInput } from './types'

// Offline sync under failure. A fake database (one row per import_hash, like the unique
// (user_id, import_hash) constraint) whose every write can succeed, arrive with its reply lost,
// never arrive, be refused, or hit a server error. Loading a fresh copy of the module over the
// same storage stands in for closing and reopening the app, or for a second tab.

type Row = TransactionInput & { import_hash: string; source: string }
type Action = 'ok' | 'lost' | 'drop' | 'refuse' | 'busy'

const db = vi.hoisted(() => ({
  rows: [] as Row[],
  plan: [] as Action[],
  writes: 0,
  userId: 'u1',
  onWrite: undefined as undefined | (() => void),
  // a write can be held up on its way to the database (a slow connection), then arrive later
  hold: undefined as undefined | (() => Promise<void>),
}))

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
vi.mock('./refresh', () => ({ refreshAll: vi.fn(async () => {}) }))
vi.mock('./supabase', async () => {
  const { OFFLINE_NAME } = await import('./online')
  const offline = { error: { message: `${OFFLINE_NAME}: try again when you’re connected.` }, status: 0 }
  async function write(apply: () => void) {
    db.writes++
    db.onWrite?.()
    await db.hold?.()
    const action = db.plan.shift() ?? 'ok'
    if (action === 'drop') return offline
    if (action === 'refuse') return { error: { message: 'insert or update on table "transactions" violates foreign key constraint', code: '23503' }, status: 409 }
    if (action === 'busy') return { error: { message: 'Service unavailable' }, status: 503 }
    apply()
    return action === 'lost' ? offline : { error: null, status: 201 }
  }
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: db.userId ? { user: { id: db.userId } } : null } }) },
      from: () => ({
        upsert: (row: Row) =>
          write(() => {
            const existing = db.rows.find((r) => r.import_hash === row.import_hash)
            if (existing) Object.assign(existing, row)
            else db.rows.push({ ...row })
          }),
        delete: () => ({
          eq: (_col: string, key: string) =>
            write(() => {
              db.rows = db.rows.filter((r) => r.import_hash !== key)
            }),
        }),
      }),
    },
  }
})

const store = new Map<string, string>()
let storageFull = false
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (storageFull) throw new Error('QuotaExceededError')
    store.set(k, v)
  },
  removeItem: (k: string) => store.delete(k),
})
vi.stubGlobal('navigator', { onLine: true })

// Web Locks as browsers have them: one holder per name at a time, shared by every tab
function withLocks() {
  const queues = new Map<string, Promise<unknown>>()
  vi.stubGlobal('navigator', {
    onLine: true,
    locks: {
      request: <T>(name: string, fn: () => Promise<T>) => {
        const run = (queues.get(name) ?? Promise.resolve()).then(fn)
        queues.set(name, run.catch(() => {}))
        return run
      },
    },
  })
}

// holds up the next write until release() is called; later writes go straight through
function holdNextWrite() {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  db.hold = () => {
    db.hold = undefined
    return gate
  }
  return release
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

// a fresh copy of the app's outbox over the same storage: reopening the app, or another tab
async function openApp() {
  vi.resetModules()
  return import('./outbox')
}

const expense = (description: string, amount: number): TransactionInput => ({
  date: '2026-12-08',
  description,
  amount,
  type: 'expense',
  category_id: 'c-food',
})
const saved = (description: string) => db.rows.filter((r) => r.description === description)

beforeEach(() => {
  store.clear()
  storageFull = false
  db.rows = []
  db.plan = []
  db.writes = 0
  db.userId = 'u1'
  db.onWrite = undefined
  db.hold = undefined
  vi.stubGlobal('navigator', { onLine: true })
})

describe('offline sync', () => {
  it('sends the latest version of an entry edited while offline, once', async () => {
    const app = await openApp()
    const { item } = await app.queueTransaction(expense('Nasi lemak', 8.5))
    app.updatePending(item.id, expense('Nasi lemak', 9))
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 })
    expect(saved('Nasi lemak')).toEqual([expect.objectContaining({ amount: 9, source: 'manual', import_hash: `offline:${item.id}` })])
  })

  it('recovers from a sync interrupted half-way and the app being closed', async () => {
    let app = await openApp()
    await app.queueTransaction(expense('Nasi lemak', 8.5))
    await app.queueTransaction(expense('Petrol', 50))
    await app.queueTransaction(expense('Parking', 3))
    // the first one arrives; the second arrives too, but the reply is lost
    db.plan = ['ok', 'lost'] // the sync stops at the first connection problem
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 })
    expect(JSON.parse(store.get('monetra:outbox')!)).toHaveLength(2)

    app = await openApp() // closed and opened again
    expect(await app.flushOutbox()).toEqual({ sent: 2, failed: 0 })
    expect(db.rows.map((r) => r.description).sort()).toEqual(['Nasi lemak', 'Parking', 'Petrol'])
    expect(JSON.parse(store.get('monetra:outbox')!)).toEqual([])
  })

  it('keeps the edit made after a send whose reply was lost', async () => {
    const app = await openApp()
    const { item } = await app.queueTransaction(expense('Roti canai', 4))
    db.plan = ['lost']
    await app.flushOutbox()
    expect(saved('Roti canai')[0].amount).toBe(4) // the server has the old version already
    app.updatePending(item.id, expense('Roti canai', 5.5))
    await app.flushOutbox()
    expect(saved('Roti canai')).toEqual([expect.objectContaining({ amount: 5.5 })])
  })

  it('sends an edit made while that entry was being sent', async () => {
    const app = await openApp()
    const { item } = await app.queueTransaction(expense('Teh tarik', 3.2))
    db.onWrite = () => {
      db.onWrite = undefined
      app.updatePending(item.id, expense('Teh tarik', 3.5))
    }
    await app.flushOutbox()
    expect(saved('Teh tarik')).toEqual([expect.objectContaining({ amount: 3.5 })])
    expect(JSON.parse(store.get('monetra:outbox')!)).toEqual([])
  })

  it('adds a retried save once, when the first attempt arrived but its reply was lost', async () => {
    const app = await openApp()
    const id = crypto.randomUUID()
    // the first attempt reached the database under the same key, then the app queued it
    db.rows.push({ ...expense('Grab', 18), import_hash: app.syncKey(id), source: 'manual' })
    await app.queueTransaction(expense('Grab', 18), id)
    await app.flushOutbox()
    expect(saved('Grab')).toHaveLength(1)
  })

  it('keeps going past an entry the database refuses, keeps it with the reason, and sends it once edited', async () => {
    const app = await openApp()
    const { item: bad } = await app.queueTransaction(expense('Mamak supper', 12))
    await app.queueTransaction(expense('Grab to office', 18))
    db.plan = ['refuse']
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 1 })
    expect(saved('Grab to office')).toHaveLength(1)
    const kept = JSON.parse(store.get('monetra:outbox')!)
    expect(kept).toEqual([expect.objectContaining({ id: bad.id })])
    expect(kept[0].error).toBeTruthy()

    // not retried on its own (it would only fail again)...
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 })
    // ...until it's fixed
    app.updatePending(bad.id, { ...expense('Mamak supper', 12), category_id: null })
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 })
    expect(saved('Mamak supper')).toEqual([expect.objectContaining({ category_id: null })])
  })

  it('stops on a server error and tries again later', async () => {
    const app = await openApp()
    await app.queueTransaction(expense('Petrol', 50))
    db.plan = ['busy']
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 })
    expect(JSON.parse(store.get('monetra:outbox')!)[0].error).toBeUndefined()
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 })
  })

  it('deletes an entry deleted while waiting, even if an earlier send arrived', async () => {
    const app = await openApp()
    const { item } = await app.queueTransaction(expense('Wrong entry', 99))
    db.plan = ['lost']
    await app.flushOutbox()
    expect(saved('Wrong entry')).toHaveLength(1)
    app.removePending(item.id)
    await app.flushOutbox()
    expect(saved('Wrong entry')).toHaveLength(0)
    expect(JSON.parse(store.get('monetra:outbox')!)).toEqual([])
  })

  it('puts a deleted entry back with Undo', async () => {
    const app = await openApp()
    const { item } = await app.queueTransaction(expense('Lunch', 10))
    const removed = app.removePending(item.id)!
    app.restorePending(removed)
    await app.flushOutbox()
    expect(saved('Lunch')).toHaveLength(1)
  })

  it('keeps entries added in two tabs', async () => {
    const tabA = await openApp()
    const tabB = await openApp()
    await tabA.queueTransaction(expense('Tab A lunch', 10))
    await tabB.queueTransaction(expense('Tab B dinner', 20))
    const reopened = await openApp() // both tabs closed, app opened again
    await reopened.flushOutbox()
    expect(db.rows.map((r) => r.description).sort()).toEqual(['Tab A lunch', 'Tab B dinner'])
  })

  it('only sends the signed-in person’s entries', async () => {
    const app = await openApp()
    await app.queueTransaction(expense('Mine', 1))
    db.userId = 'u2'
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 })
    expect(db.rows).toHaveLength(0)
    db.userId = 'u1'
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 })
  })

  it('goes round again when asked while a sync is running', async () => {
    const app = await openApp()
    await app.queueTransaction(expense('First', 1))
    let second: Promise<unknown> | undefined
    db.onWrite = () => {
      db.onWrite = undefined
      second = app.queueTransaction(expense('Second', 2)).then(() => app.flushOutbox())
    }
    await app.flushOutbox()
    await second
    await app.flushOutbox()
    expect(db.rows.map((r) => r.description).sort()).toEqual(['First', 'Second'])
  })

  it('says when an entry can only be kept until the app is closed', async () => {
    const app = await openApp()
    storageFull = true
    const { kept } = await app.queueTransaction(expense('Kept in memory', 5))
    expect(kept).toBe(false)
    await app.flushOutbox()
    expect(saved('Kept in memory')).toHaveLength(1)
  })
})

describe('two tabs syncing at once', () => {
  // Coming back online fires in every open tab, so both start sending the same waiting entries.
  // Tab A's send of an entry is slow to arrive; meanwhile the entry is changed and tab B syncs.
  async function race(change: (tabB: Awaited<ReturnType<typeof openApp>>, id: string) => void) {
    withLocks()
    const tabA = await openApp()
    const tabB = await openApp()
    const { item } = await tabA.queueTransaction(expense('Lunch', 10))
    const release = holdNextWrite()
    const a = tabA.flushOutbox() // the first version, held up on the way
    await vi.waitFor(() => expect(db.writes).toBe(1))
    change(tabB, item.id)
    const b = tabB.flushOutbox()
    await tick() // without coordination, tab B's newer version arrives first
    release() // then tab A's older one arrives
    await Promise.all([a, b])
  }

  it('never lets an older version arrive after an edit', async () => {
    await race((tab, id) => tab.updatePending(id, expense('Lunch with Ali', 12)))
    expect(saved('Lunch')).toHaveLength(0)
    expect(saved('Lunch with Ali')).toHaveLength(1)
    const reopened = await openApp()
    expect(await reopened.flushOutbox()).toEqual({ sent: 0, failed: 0 }) // nothing left waiting
  })

  it('never brings back an entry deleted in the other tab', async () => {
    await race((tab, id) => tab.removePending(id))
    expect(db.rows).toHaveLength(0)
  })

  it('still sends everything when the browser has no Web Locks', async () => {
    const tabA = await openApp()
    const tabB = await openApp()
    await tabA.queueTransaction(expense('Tab A lunch', 10))
    await tabB.queueTransaction(expense('Tab B dinner', 20))
    await Promise.all([tabA.flushOutbox(), tabB.flushOutbox()])
    expect(db.rows.map((r) => r.description).sort()).toEqual(['Tab A lunch', 'Tab B dinner'])
  })
})
