import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { supabase } from './supabase'
import { refreshAll } from './refresh'
import { isOfflineError } from './online'
import { friendlyError } from './errors'
import type { Transaction, TransactionInput } from './types'

// Transactions saved while offline wait here (on this device) until there's a connection.
//
// Each entry keeps one id from the first attempt to save it, stored in the database as its
// import_hash "offline:<id>", which is unique per user. So sending is safe to repeat:
//   * a send that reached the database but whose reply was lost updates the same row next time,
//     never a second one
//   * an entry edited while waiting is sent as its latest version, even if an older version
//     already arrived
//   * an entry deleted while waiting is deleted from the database too, in case it already arrived
// The list is read again from storage before every change, so two open tabs can't overwrite
// each other's entries, and it survives closing the app half-way through a sync.
//
// Only one tab syncs at a time (a Web Lock shared by every tab). Coming back online starts a sync
// in every open tab; without the lock, one tab's older version of an entry could reach the
// database after another tab's newer one, losing an edit or bringing back a deleted entry. One
// tab sends an entry's versions one after another, so the newest always arrives last.

const KEY = 'monetra:outbox'

export type Pending = {
  id: string
  userId: string
  createdAt: string
  input: TransactionInput
  rev?: number // goes up with every edit, so a send that overlaps an edit is sent again
  deleted?: boolean // deleted while waiting: removed from the database too, then forgotten
  error?: string // the database refused it (not a connection problem): kept until edited or deleted
}

// how an entry is found in the database
export const syncKey = (id: string) => `offline:${id}`

const listeners = new Set<() => void>()
let storageWorks = true
let cache: Pending[] = read() ?? []

function read(): Pending[] | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Pending[]) : []
  } catch {
    return null
  }
}

// What's queued now, including changes made in other tabs
const current = () => (storageWorks && read()) || cache

// Read, change and write back in one step. Returns false if it could only be kept in memory
// (storage full or blocked), i.e. it's lost if the app is closed before it syncs.
function change(fn: (items: Pending[]) => Pending[]): boolean {
  cache = fn(current())
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
    storageWorks = true
  } catch {
    storageWorks = false
  }
  listeners.forEach((notify) => notify())
  return storageWorks
}

// another tab changed the queue: show it here too
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return
    const fresh = read()
    if (!fresh || !storageWorks) return
    cache = fresh
    listeners.forEach((notify) => notify())
  })
}

const currentUserId = async () => (await supabase.auth.getSession()).data.session?.user.id ?? ''

// Keeps an entry on this device. Pass the id already used for a save attempt that failed, so a
// copy that did reach the database is updated rather than added again.
export async function queueTransaction(input: TransactionInput, id: string = crypto.randomUUID()) {
  const item: Pending = { id, userId: await currentUserId(), createdAt: new Date().toISOString(), input, rev: 0 }
  const kept = change((items) => [...items.filter((p) => p.id !== id), item])
  return { item, kept }
}

// An edit while it's still waiting: sent as this latest version
export function updatePending(id: string, input: TransactionInput): boolean {
  let found = false
  change((items) =>
    items.map((p) => {
      if (p.id !== id || p.deleted) return p
      found = true
      return { ...p, input, rev: (p.rev ?? 0) + 1, error: undefined }
    })
  )
  return found
}

// Deleted while waiting: hidden at once, and deleted from the database too in case an earlier
// send arrived. Returns the entry as it was, so Undo can put it back.
export function removePending(id: string): Pending | undefined {
  const item = current().find((p) => p.id === id && !p.deleted)
  if (item) change((items) => items.map((p) => (p.id === id ? { ...p, deleted: true, rev: (p.rev ?? 0) + 1 } : p)))
  return item
}

export function restorePending(item: Pending) {
  change((items) => [...items.filter((p) => p.id !== item.id), { ...item, deleted: false, rev: (item.rev ?? 0) + 2 }])
}

// Shown in lists with a "Waiting to sync" label; ids start with "pending:"
export const PENDING_PREFIX = 'pending:'
export const pendingAsTransaction = (p: Pending): Transaction => ({
  id: PENDING_PREFIX + p.id,
  ...p.input,
  source: 'pending',
  ...(p.error ? { sync_error: p.error } : {}),
})

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

// Entries still waiting for whoever is signed in (not the ones deleted while waiting)
export function usePending(userId: string | undefined) {
  const all = useSyncExternalStore(subscribe, () => cache)
  return userId ? all.filter((p) => p.userId === userId && !p.deleted) : []
}

export type FlushResult = { sent: number; failed: number }

// A connection problem or a busy server is worth trying again; anything else (say, a category
// deleted on another device) won't go through until the entry is changed.
const tryAgainLater = (error: { message?: string }, status: number) =>
  isOfflineError(error) || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500

type Outcome = { ok: true } | { ok: false; later: boolean; message: string }

async function send(item: Pending): Promise<Outcome> {
  const key = syncKey(item.id)
  const { error, status } = item.deleted
    ? await supabase.from('transactions').delete().eq('import_hash', key)
    : // merge on conflict: a copy that arrived earlier becomes this latest version
      await supabase.from('transactions').upsert({ ...item.input, source: 'manual', import_hash: key }, { onConflict: 'user_id,import_hash' })
  if (!error) return { ok: true }
  return { ok: false, later: tryAgainLater(error, status), message: friendlyError(error) }
}

const same = (a: Pending, b: Pending) => (a.rev ?? 0) === (b.rev ?? 0) && Boolean(a.deleted) === Boolean(b.deleted)

async function flushOnce(): Promise<FlushResult> {
  let sent = 0
  let failed = 0
  let changed = false
  const userId = await currentUserId()
  if (!userId) return { sent, failed }

  for (const queued of current().filter((p) => p.userId === userId && !p.error)) {
    let item: Pending | undefined = queued
    // at most a few rounds if it keeps being edited while it's being sent
    for (let round = 0; item && round < 3; round++) {
      const outcome = await send(item)
      if (!outcome.ok && outcome.later) {
        if (changed) await refreshAll()
        return { sent, failed } // no connection: stop here, the rest waits for the next try
      }
      const sentItem: Pending = item
      const now = current().find((p) => p.id === sentItem.id)
      if (!outcome.ok) {
        // changed while it was being sent: try the new version instead
        if (now && !same(now, sentItem)) {
          item = now
          continue
        }
        // the database refused it: keep it (unless it was being deleted) and say why, once
        if (now) {
          if (sentItem.deleted) change((items) => items.filter((p) => p.id !== sentItem.id))
          else {
            change((items) => items.map((p) => (p.id === sentItem.id ? { ...p, error: outcome.message } : p)))
            failed++
            toast.error(`Couldn’t add “${sentItem.input.description}”`, {
              description: `${outcome.message} It’s kept on this device: edit or delete it in Transactions.`,
              duration: 10_000,
            })
          }
        }
        item = undefined
        continue
      }
      changed = true
      if (!now || same(now, sentItem)) {
        // done: forget it, unless another tab changed it in the meantime
        change((items) => items.filter((p) => !(p.id === sentItem.id && same(p, sentItem))))
        if (!sentItem.deleted) sent++
        item = undefined
      } else {
        item = now // edited, deleted or restored while it was being sent: send that too
      }
    }
  }
  if (changed) await refreshAll()
  return { sent, failed }
}

let flushing: Promise<FlushResult> | null = null
let again = false

// Runs fn while holding the sync lock: other tabs wait their turn, then see what's still waiting.
// Browsers without Web Locks (before Safari 15.4) sync as before, a tab at a time on its own.
const SYNC_LOCK = 'monetra:outbox-sync'
function oneTabAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  return locks ? locks.request(SYNC_LOCK, fn) : fn()
}

// Sends waiting entries. Stops at the first connection problem and tries again later. Asked
// again while it's running, it goes round once more afterwards, so nothing changed meanwhile
// is missed.
export function flushOutbox(): Promise<FlushResult> {
  if (flushing) {
    again = true
    return flushing
  }
  flushing = (async () => {
    const total: FlushResult = { sent: 0, failed: 0 }
    try {
      await oneTabAtATime(async () => {
        do {
          again = false
          const r = await flushOnce()
          total.sent += r.sent
          total.failed += r.failed
        } while (again)
      })
    } finally {
      flushing = null
    }
    return total
  })()
  return flushing
}
