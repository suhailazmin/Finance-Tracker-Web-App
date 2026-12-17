import { friendlyError } from './errors'
import { supabase } from './supabase'

// Phone notifications for bill and budget reminders. The phone subscribes with the app's public
// VAPID key; the subscription is saved in push_subscriptions, and the daily job
// (scripts/send-reminders.ts) sends to it.

export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? ''

export type PushSupport =
  | 'ok'
  | 'not-configured' // the app wasn't built with a VAPID key
  | 'needs-install' // iPhone/iPad: only apps added to the Home Screen can get notifications
  | 'unsupported'

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function pushSupport(): PushSupport {
  if (!VAPID_PUBLIC_KEY) return 'not-configured'
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'ok'
}

// the base64url public key as the bytes PushManager wants
function keyBytes(base64url: string) {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

async function registration() {
  // the service worker is only there in the production build (npm run build / preview / Vercel)
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => window.setTimeout(() => r(null), 4000))])
  if (!reg) throw new Error('Reminders need the installed or deployed app (the service worker isn’t running here).')
  return reg
}

export async function currentSubscription() {
  if (pushSupport() !== 'ok') return null
  const reg = await registration().catch(() => null)
  return reg ? reg.pushManager.getSubscription() : null
}

export type ReminderPrefs = { bills: boolean; budgets: boolean }

// Asks for permission, subscribes this device and saves it with the chosen reminders
export async function enableReminders(prefs: ReminderPrefs): Promise<string | undefined> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return permission === 'denied'
      ? 'Notifications are blocked for Monetra. Allow them in your browser or phone settings, then try again.'
      : 'Notifications weren’t allowed.'
  }
  let sub: PushSubscription
  try {
    const reg = await registration()
    sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  } catch (e) {
    // the browser's own push service said no (blocked, private mode, or not supported here)
    return `This browser couldn’t sign up for notifications (${(e as Error).message}). Check notifications are allowed for Monetra, or try Chrome or Safari on your phone.`
  }
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, ...prefs }, { onConflict: 'user_id,endpoint' })
  return error ? friendlyError(error) : undefined
}

export async function updateReminderPrefs(prefs: ReminderPrefs) {
  const sub = await currentSubscription()
  if (!sub) return 'Turn reminders on first.'
  const { error } = await supabase.from('push_subscriptions').update(prefs).eq('endpoint', sub.endpoint)
  return error ? friendlyError(error) : undefined
}

export async function disableReminders() {
  const sub = await currentSubscription()
  if (!sub) return undefined
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  return undefined
}

export async function savedPrefs(): Promise<ReminderPrefs | null> {
  const sub = await currentSubscription()
  if (!sub) return null
  const { data } = await supabase.from('push_subscriptions').select('bills, budgets').eq('endpoint', sub.endpoint).maybeSingle()
  return (data as ReminderPrefs | null) ?? { bills: true, budgets: true }
}

// A notification shown straight away on this device, to check they come through
export async function testNotification() {
  const reg = await registration()
  await reg.showNotification('Reminders are on', {
    body: 'This is what a Monetra reminder looks like. You’ll get them in the morning.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'monetra-test',
  })
}
