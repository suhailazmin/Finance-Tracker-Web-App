// Daily reminder job, run by .github/workflows/reminders.yml (Node 24 runs this TypeScript as is).
// For everyone who turned reminders on: bills due tomorrow and budgets nearly or already used up,
// sent as phone notifications. Each reminder is recorded in sent_reminders so it's only sent once.
//
// Needs: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
// (and optionally VAPID_SUBJECT). Without them it explains what's missing and stops without failing.

import { createClient } from '@supabase/supabase-js'
import * as webpush from 'web-push' // version 4 has named exports only, no default
import { remindersFor, spentPerCategory, type ReminderBill, type ReminderBudget, type ReminderSpend } from '../src/lib/reminders.ts'
import { fetchAll } from '../src/lib/fetchAll.ts'
import { kindsOf } from '../src/lib/flow.ts'
import type { Category } from '../src/lib/types.ts'

const env = process.env
const missing = ['VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].filter((k) => !env[k])
if (missing.length) {
  console.log(`Reminders aren't set up yet (missing: ${missing.join(', ')}). See "Bill reminders" in the README.`)
  process.exit(0)
}

webpush.setVapidDetails(env.VAPID_SUBJECT || 'https://finance-tracker-web-app-2msr.vercel.app', env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!)
// the service role reads every user's rows; each query below is filtered to one user
const db = createClient(env.VITE_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

type Subscription = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; bills: boolean; budgets: boolean }

const pad = (n: number) => String(n).padStart(2, '0')
const today = new Date() // the workflow sets TZ=Asia/Kuala_Lumpur
const monthFirst = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-01`
const monthLast = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate())}`

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${what}: ${error.message}`)
  return data as T
}

// in pages: Supabase returns at most 1,000 rows per request
const subs = await must<Subscription[]>(
  fetchAll((first, last) => db.from('push_subscriptions').select('*').order('id').range(first, last)),
  'reading subscriptions'
)
const byUser = new Map<string, Subscription[]>()
for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s])
console.log(`${subs.length} device(s) for ${byUser.size} people`)

let sent = 0
for (const [userId, devices] of byUser) {
  const [bills, budgets, categories, spending, already] = await Promise.all([
    must<ReminderBill[]>(db.from('recurring_transactions').select('id, description, amount, type, day_of_month, start_month, last_month, active').eq('user_id', userId), 'recurring'),
    must<{ id: string; category_id: string; limit_amount: number }[]>(db.from('budgets').select('id, category_id, limit_amount').eq('user_id', userId).eq('month', monthFirst), 'budgets'),
    // '*' so these work before and after the migrations that add a category's kind and a
    // transaction's to_account_id and goal_id (missing ones count as plain spending)
    must<Pick<Category, 'id' | 'name' | 'kind'>[]>(db.from('categories').select('*').eq('user_id', userId), 'categories'),
    must<ReminderSpend[]>(
      fetchAll((first, last) =>
        db.from('transactions').select('*').eq('user_id', userId).eq('type', 'expense').gte('date', monthFirst).lte('date', monthLast).order('id').range(first, last)
      ),
      'transactions'
    ),
    must<{ key: string }[]>(db.from('sent_reminders').select('key').eq('user_id', userId), 'sent reminders'),
  ])
  // counted as the Budgets page counts it: transfers and goal savings aren't spending
  const spent = spentPerCategory(spending, kindsOf(categories))
  const named: ReminderBudget[] = budgets.map((b) => ({
    ...b,
    limit_amount: Number(b.limit_amount),
    categoryName: categories.find((c) => c.id === b.category_id)?.name ?? 'Category',
    spent: spent.get(b.category_id) ?? 0,
  }))
  const done = new Set(already.map((r) => r.key))
  const due = remindersFor({ today, bills: bills.map((b) => ({ ...b, amount: Number(b.amount) })), budgets: named }).filter((r) => !done.has(r.key))

  for (const reminder of due) {
    let delivered = false
    for (const d of devices.filter((d) => (reminder.kind === 'bill' ? d.bills : d.budgets))) {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify({ title: reminder.title, body: reminder.body, url: reminder.url, tag: reminder.key })
        )
        delivered = true
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // the phone unsubscribed or the app was removed: forget this device
        if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', d.id)
        else console.warn(`push failed (${status ?? 'network'})`)
      }
    }
    if (delivered) {
      await db.from('sent_reminders').upsert({ user_id: userId, key: reminder.key }, { onConflict: 'user_id,key', ignoreDuplicates: true })
      sent++
    }
  }
}
console.log(`sent ${sent} reminder(s)`)
