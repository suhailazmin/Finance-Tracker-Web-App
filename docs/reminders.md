# Bill and budget reminders

[← Back to the README](../README.md)

Reminders are phone notifications sent by a GitHub Actions job ([`.github/workflows/reminders.yml`](../.github/workflows/reminders.yml) runs [`scripts/send-reminders.ts`](../scripts/send-reminders.ts) at 08:37 and 13:37 Malaysia time; GitHub can start scheduled runs late, so the second run catches anything the first missed, and nothing is sent twice). To switch them on:

1. If your database was made before reminders existed, run [`supabase/migrations/20261204_reminders.sql`](../supabase/migrations/20261204_reminders.sql) in its SQL Editor. A database made from today's `schema.sql` already has them.
2. Make a key pair: `npx web-push generate-vapid-keys`.
3. In **Vercel → Settings → Environment Variables**, add `VITE_VAPID_PUBLIC_KEY` (type **Config**) with the **public** key for Production and Preview, and redeploy. Putting it in `.env.local` lets you try turning reminders on with `npm run preview`, but that saves to the staging database, and reminders are only sent from the live one.
4. In **GitHub → Settings → Secrets and variables → Actions**, add `SUPABASE_SERVICE_ROLE_KEY` (the **live** project's **Project Settings → API Keys → service_role**), `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
5. In Monetra, open **Account → Reminders → Turn on reminders**. On iPhone, add Monetra to the Home Screen first and open it from there (iOS 16.4 or later).
6. To try it straight away: **GitHub → Actions → Send reminders → Run workflow**.

> The service_role key can read every account's data, so it only goes in GitHub's encrypted secrets: never in the app, `.env.local` or Vercel. The private VAPID key likewise stays in GitHub only.
