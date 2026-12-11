// web-push ships without types. Just what scripts/send-reminders.ts uses, so it can be type-checked.
declare module 'web-push' {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } }
  const webpush: {
    setVapidDetails(subject: string, publicKey: string, privateKey: string): void
    // rejects with an error carrying statusCode (e.g. 404 or 410 when the phone has unsubscribed)
    sendNotification(subscription: Subscription, payload?: string): Promise<unknown>
  }
  export default webpush
}
