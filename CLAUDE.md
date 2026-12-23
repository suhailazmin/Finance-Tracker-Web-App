# Monetra

A personal expense tracker for Malaysia (amounts in RM). Built with React 19, TypeScript and Vite.
Supabase holds the data and handles sign-in. It runs on Vercel.

## Commands
- `npm run dev`: the app at http://localhost:5173. The offline service worker is off here, and
  `api/scan-receipt.ts` (receipt scanning) does not run.
- `npm run build`: type-check (`tsc -b`, strict) and build. `npm run lint`: Oxlint, not ESLint.
- `npm test`: Vitest unit tests (`src/**/*.test.ts`).
- `npm run test:e2e`: Playwright browser tests (`e2e/*.e2e.ts`) against a fake database.
  First time only: `npx playwright install chromium`.
- Run all four (test, lint, build, test:e2e) before opening a PR. CI runs the same ones.
- On this Windows machine, run npm and Vitest from PowerShell, not Git Bash. In Git Bash every
  Vitest suite fails.

## How it deploys
- Vercel deploys every merge. `main` is the live app. `staging` is the test copy (behind Vercel
  sign-in). Every PR gets its own preview link.
- Branch new work from `staging` and open PRs into `staging`. Publish with a `staging` → `main`
  PR, and only when the user asks.
- Urgent live fix: branch from `main`, PR into `main`, then a `main` → `staging` PR.
- A GitHub ruleset blocks pushing straight to `main` or `staging`: changes go in only through
  a PR with green CI (`check` and `browser tests`).
- Two Supabase projects. Live is used by `main`. Staging is used by `staging`, PR previews and
  `.env.local`, so local work never touches real data.
- Reminders (`scripts/send-reminders.ts`) run daily from GitHub Actions, on the live project only.

## Database changes
- Add a new file in `supabase/migrations/` and put the same SQL in `supabase/schema.sql`.
- The user runs migrations by hand in the Supabase SQL Editor: on staging after the PR merges,
  on live just before publishing. Tell them which file to run. Never run SQL on a real project.
- Code must still work on a database the migration hasn't reached yet: fall back, or show the
  setup step, as the existing pages do. `e2e/fakeDb.ts` can fake this with `missingColumns`.
- New tables need row-level security, so each user sees only their own rows.

## Rules for every task
- Amounts are always positive (`numeric(12,2)`, `amount > 0`). `type` ('income' or 'expense')
  says which way the money went. Never store a negative amount.
- Anything that adds rows up must read them all with `fetchAll` (`src/lib/fetchAll.ts`).
  Supabase stops at 1,000 rows without saying so. End the order with a unique column like `id`.
- Dates are `yyyy-MM-dd` strings in local (Malaysia) time. Make them with date-fns
  `format(d, 'yyyy-MM-dd')`, not `toISOString()`, which is UTC and can give the wrong day.
- Goals and accounts are soft-deleted (`deleted_at`). Hide them from lists, but keep them for
  the old transactions that still point at them.
- The browser tests answer every Supabase call from `e2e/fakeDb.ts`. A query that uses a filter
  it doesn't handle yet needs adding there too.
- Every `VITE_` value ends up in the public page. Never put the service_role key,
  `ANTHROPIC_API_KEY` or any other secret in front-end code, and never commit `.env.local`.
