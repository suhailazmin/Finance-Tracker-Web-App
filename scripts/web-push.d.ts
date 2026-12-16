// web-push ships without types. Just what scripts/send-reminders.ts uses, so it can be type-checked.
// Since version 4 it's an ES module with named exports only (no default export).
declare module 'web-push' {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } }
  export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void
  // rejects with an error carrying statusCode (e.g. 404 or 410 when the phone has unsubscribed)
  export function sendNotification(subscription: Subscription, payload?: string): Promise<unknown>
}
