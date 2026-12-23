# Setup

[← Back to the README](../README.md)

Run Monetra on your own computer with your own Supabase project. To put it online, see [Deploying](deploying.md).

## 1. Requirements

- Node.js **20.19+** or **22.12+**
- A free [Supabase](https://supabase.com) project (or two, to keep a separate staging database, see [Two databases](deploying.md#two-databases-live-and-staging))

## 2. Set up the database

In the Supabase dashboard, open **SQL Editor → New query**, paste in [`supabase/schema.sql`](../supabase/schema.sql) and click **Run**. This creates:

- the tables (`categories`, `transactions`, `category_rules`, `budgets`, `savings_goals`, `recurring_transactions`, `accounts`, `push_subscriptions` and `sent_reminders` for reminders, and `receipt_scans` and `receipt_scan_settings` for receipt scanning's daily limits)
- row-level security, so each user only sees their own rows
- links that stay within one user's records: a transaction, budget or rule can only point at your own category, account or savings goal
- a trigger that gives every new user default categories and merchant rules
- a trigger that keeps transfers counted as transfers when an account they used is deleted
- `deleted_at` on goals and accounts: deleting one hides it, so **Undo** brings it back with every transaction and recurring item still linked

> **Already set up from an older version?** Run [`supabase/migrations/20261127_recurring_transactions.sql`](../supabase/migrations/20261127_recurring_transactions.sql) once to add recurring transactions. Until then, the Recurring page shows these steps and the rest of the app works as normal. Run [`supabase/migrations/20261130_more_default_categories.sql`](../supabase/migrations/20261130_more_default_categories.sql) too, so new sign-ups start with the full category list, and [`supabase/migrations/20261201_category_kinds.sql`](../supabase/migrations/20261201_category_kinds.sql) so categories can count as transfers or refunds (until then every category counts as plain spending or income). For accounts, goal-linked transfers and reminders, also run [`20261202_accounts.sql`](../supabase/migrations/20261202_accounts.sql), [`20261203_goal_links.sql`](../supabase/migrations/20261203_goal_links.sql) and [`20261204_reminders.sql`](../supabase/migrations/20261204_reminders.sql); each page explains the step until it has run. Finally, run [`20261208_same_owner_links.sql`](../supabase/migrations/20261208_same_owner_links.sql) so the database itself refuses links to another user's category, account or goal, and then [`20261208_transfers_survive_account_delete.sql`](../supabase/migrations/20261208_transfers_survive_account_delete.sql) so deleting an account keeps its transfers counted as transfers. Last, [`20261210_soft_delete_goals_accounts.sql`](../supabase/migrations/20261210_soft_delete_goals_accounts.sql) makes deleting a goal or account undoable without losing its progress or balance (until then, deletes work the old way), and [`20261210_receipt_scan_limits.sql`](../supabase/migrations/20261210_receipt_scan_limits.sql) adds receipt scanning's daily limits (until then, scanning is switched off rather than unlimited). Then [`20261221_import_batches.sql`](../supabase/migrations/20261221_import_batches.sql) gives each statement import its own id, so **Past imports** keeps two imports from the same bank apart and **Remove** takes out exactly one (until then, imports are told apart by time, and two from one bank a minute or two apart show as one).

## 3. Configure and run

```bash
git clone https://github.com/suhailazmin/Finance-Tracker-Web-App.git
cd Finance-Tracker-Web-App
npm install
cp .env.example .env.local
```

Fill in `.env.local` from **Supabase → Project Settings → API** (use the staging project if you have one, see [Two databases](deploying.md#two-databases-live-and-staging)):

```bash
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key   # the publishable/anon key — never the service_role key
```

Then start the app:

```bash
npm run dev
```

Open http://localhost:5173 and create an account.

> **Sign-in links and Google:** in Supabase go to **Authentication → URL Configuration** and add `http://localhost:5173/**` (and later your deployed URL) to **Redirect URLs**. To use Google sign-in, enable it under **Authentication → Sign In / Providers**.

> **Max rows:** leave the Data API's **Max rows** setting (in the Supabase project settings) at its default of 1,000, or higher. Supabase returns at most that many rows per request, and Monetra reads 1,000 at a time, so with a lower setting totals would leave rows out.

## Scripts and tests

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload (the offline service worker is off here) |
| `npm run build` | Type-check (TypeScript strict mode) and build for production into `dist/`, including the service worker |
| `npm run preview` | Serve the production build locally. Use this to try offline mode |
| `npm run lint` | Lint with Oxlint |
| `npm test` | Run the tests for the money maths: budgets, goal plans, auto-categorize rules, forecasts, offline sync, and a check that every total, chart, budget, forecast, balance and goal agrees across thousands of random months (`npm run test:watch` reruns them as you edit) |
| `npm run test:e2e` | Run the browser tests: the real app in Chromium, at desktop and phone sizes, against a fake database with made-up data, so nothing reaches Supabase. They open every page, add, edit and delete a transaction, open the forms that are folded away on phones, check a budget heading over its limit says so, add to and withdraw from a savings goal, import a statement (twice, to check nothing is added again), check the Dashboard's numbers, greeting, category colours, forecast and desktop layout, and add up a month of more than 1,000 transactions. The first time, run `npx playwright install chromium` |

Every pull request runs the tests, lint, a production build and the browser tests on GitHub Actions ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)). When a browser test fails, the run's **playwright-report** download shows what the page looked like. A pull request into `main` or `staging` can only be merged once these pass (see [Protected branches](deploying.md#protected-branches)).

**Keeping packages up to date:** every Monday, [Dependabot](../.github/dependabot.yml) opens a pull request into `staging` when a package or GitHub Action has a new version: minor and patch updates together, a major update on its own. CI checks it like any other pull request; merge it if it's green, then publish as usual. Dependabot's security alerts are on too (**Settings → Code security**). They warn you when a package the app uses, or a package one of those pulls in, has a known security hole.

## Project structure

```text
api/
└── scan-receipt.ts  Vercel function: reads a receipt photo with Claude
scripts/
└── send-reminders.ts  Daily bill and budget reminders (run by GitHub Actions)
src/
├── pages/           Dashboard, Transactions, Import, Recurring, Budgets, Goals, Accounts, Categories, Rules, Account, Login
│                    (each loads on demand)
├── components/      Layout (sidebar, header, phone tab bar, Ctrl+K search), cards, forms, forecast, pull-to-refresh, dialogs
│   ├── charts/      Cashflow, daily spending and category breakdown
│   └── ui/          shadcn/ui components
├── hooks/           Data hooks (useTransactions, useTransactionSearch, useRecurring, useBudgets, …)
├── lib/             Supabase client and money logic: totals, forecast, account balances, goals, recurring dates,
│                    CSV import/export, categorization rules, offline outbox, theme, hide-amounts, undo,
│                    the list of pages (nav.ts)
├── auth/            Session context and the route guard
└── assets/          Monetra logos
e2e/                 Browser tests (Playwright), with a fake Supabase and made-up data
supabase/
├── schema.sql       Database tables, security policies and new-user defaults
└── migrations/      Changes for databases created from an older schema
public/              Favicon, app icons and the web app manifest
```
