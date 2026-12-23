# Deploying

[← Back to the README](../README.md)

Putting Monetra online with Vercel, and how changes go from a branch to the live app.

1. Import the repo into [Vercel](https://vercel.com). The Vite preset works as-is.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables, type **Config** (they're built into the page anyway, so Vercel won't save a `VITE_` variable as a secret). To keep a separate test database, see [Two databases](#two-databases-live-and-staging) below.
3. Add the deployed URL to Supabase's **Redirect URLs**.

[`vercel.json`](../vercel.json) sends every path except `/api/` to `index.html`, so routes like `/budgets` still work when you refresh the page. When a new version is deployed, open copies of the app show a **Reload** prompt instead of refreshing mid-task.

## From a new feature to the live app

```
feature branch ──PR──▶ staging ──PR──▶ main
                     (try it here)   (live app)
```

| Branch | What it is | Address |
|---|---|---|
| `main` | The live app; every merge goes to production. The default branch. | `finance-tracker-web-app-2msr.vercel.app` |
| `staging` | Where changes are tried before going live. | `finance-tracker-web-app-2msr-git-staging-azmin.vercel.app` (behind Vercel sign-in) |

1. **Build** the feature on its own branch, made from `staging` (e.g. `feat/receipt-scan`). Before opening a PR, run `npm test`, `npm run lint`, `npm run build` and `npm run test:e2e`.
2. **Open a pull request into `staging`.** Vercel adds a preview link for the PR itself.
3. **Merge it.** If it adds a file in `supabase/migrations/`, run that file in the **staging** project's SQL Editor. Vercel deploys `staging` in about a minute; try the change there, on your phone too. Delete the feature branch.
4. **Repeat** for more changes. They collect on `staging` while the live app stays as it is. Fix anything that isn't right with another PR into `staging`.
5. **Publish:** if the changes include a new file in `supabase/migrations/`, run it on the **live** Supabase project first (it already ran on staging in step 3). Then open a pull request from `staging` into `main` and merge it. Vercel deploys the live app in about a minute, and open copies of the app show a **Reload** prompt.

**Changing the database:** add the change as a new file in `supabase/migrations/` and the same statements to `supabase/schema.sql`. Run the migration on the **staging** project when the PR merges into `staging`, and on the **live** project just before publishing. Never the other way round: the live app should only meet a database change that's already been tried.

**Urgent fix to the live app:** branch from `main`, open the PR straight into `main`, then open a pull request from `main` into `staging` and merge it, so the two don't drift apart. Pushing straight to `staging` is refused (see [Protected branches](#protected-branches)).

**Things to know about staging:**
- It has its **own database** (see below), so accounts and data there are separate from the live app. Sign up again on staging; your live sign-in won't work there.
- After a staging deploy, an open copy of the app keeps running the old version until you press **Reload** on the prompt. If staging still shows live data after the database switch, clear the site's data (DevTools → **Application → Storage → Clear site data**).
- Nothing stops a pull request from targeting `main` directly, so check the base branch says `staging` when opening one.

## Protected branches

A GitHub ruleset, **Protect main and staging** (under **Settings → Rules → Rulesets**), applies to both branches:

- Changes only arrive through a pull request. Pushing straight to `main` or `staging` is refused.
- A pull request can only be merged once both CI checks, `check` and `browser tests`, have passed.
- Neither branch can be deleted or force-pushed.

In an emergency, a repository admin can still merge a pull request whose checks haven't passed, using the bypass option when merging. GitHub's **Automatically delete head branches** setting is off on purpose, so feature branches are deleted by hand after merging (step 3 above).

## Two databases: live and staging

There are two Supabase projects, both on the free plan:

| Supabase project | Used by | Vercel environment |
|---|---|---|
| The live project | `main`, the live app | **Production** |
| A staging project (`…-Staging`) | `staging`, every PR preview, and `npm run dev` / `npm run preview` on your computer | **Preview** |

The app finds its database only through `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, so the split is all settings:

1. **Make the staging project:** create a second Supabase project and run [`supabase/schema.sql`](../supabase/schema.sql) in its SQL Editor (that one file includes every migration).
2. **Sign-in settings for staging:** in **Authentication → URL Configuration**, set **Site URL** to the staging address and add these **Redirect URLs**: `https://finance-tracker-web-app-2msr-*-azmin.vercel.app/**` (staging and every PR preview), `http://localhost:5173/**` and `http://localhost:4173/**`. Optionally turn off **Confirm email** under **Sign In / Providers → Email** so test accounts work straight away.
3. **Google sign-in for staging:** in Google Cloud, open the same OAuth client and add `https://<staging-project-id>.supabase.co/auth/v1/callback` to **Authorized redirect URIs** (keep the live one). Then enable **Google** in the staging project's **Sign In / Providers** with that client's ID and a secret.
4. **Vercel:** keep two of each variable, both type **Config**: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production** with the live values, and again for **Preview** with the staging values. `VITE_` values are built into the page, so **redeploy** after changing them.
5. **Your computer:** put the **staging** values in `.env.local`, so local testing never touches real data.

`VITE_VAPID_PUBLIC_KEY` and `ANTHROPIC_API_KEY` apply to both environments. Reminders ([below](reminders.md)) are sent only from the live project.

## Keeping the free Supabase projects awake

Supabase pauses free projects after about a week without activity. The workflow in [`.github/workflows/keep-supabase-awake.yml`](../.github/workflows/keep-supabase-awake.yml) uses both projects every day so that doesn't happen. People use the live app, so a tiny read-only query is enough there. Staging only gets this check, and Supabase didn't count an anonymous query as activity, so for staging the workflow signs in as a test user, reads that user's rows like the app does, and signs out again. It needs repository secrets, under **Settings → Secrets and variables → Actions**:

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the **live** project.
- `STAGING_SUPABASE_URL` and `STAGING_SUPABASE_ANON_KEY`: the **staging** project. Without them the staging check is skipped with a warning, and staging may pause; if it does, restore it from the Supabase dashboard.
- `STAGING_TEST_EMAIL` and `STAGING_TEST_PASSWORD`: a user that exists only in the **staging** project. Make it in the staging project's **Authentication → Users → Add user → Create new user**, with **Auto Confirm User** ticked, and a long random password. Without these the staging check only reads anonymously, with a warning.

If a run fails, GitHub emails you, which usually means a project was paused. Restore it from the Supabase dashboard.
