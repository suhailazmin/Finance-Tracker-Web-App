<p align="center">
  <img src="src/assets/monetra-logo2.png" alt="Monetra – Expenses Tracker" width="220" />
</p>

<p align="center">
  A personal expense tracker for Malaysia: log what you earn and spend in RM, import bank statements,
  set budgets, save towards goals, and see where the month is heading before it ends.
</p>

<p align="center">
  <a href="https://finance-tracker-web-app-2msr.vercel.app/"><strong>Live demo →</strong></a>
  <br />
  <sub>Create a free account to try it. Your data is private to your account.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/desktop-dashboard.png" alt="Monetra dashboard on desktop: a greeting and your total balance, stat tiles, your priorities and the month-end forecast" width="900" />
</p>

## Screenshots

Monetra works on desktop and phone. On a phone it installs to the Home Screen, opens full screen and keeps working offline.

| Dashboard | Month-end forecast | Search | Recurring |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/phone-dashboard.png" alt="Dashboard on a phone" width="200" /> | <img src="docs/screenshots/phone-forecast.png" alt="Month-end forecast, with how much of the month’s income should be left" width="200" /> | <img src="docs/screenshots/phone-search.png" alt="Searching grab across all months, with matches highlighted" width="200" /> | <img src="docs/screenshots/phone-recurring.png" alt="Recurring salary, bills and rent with auto and ask-first modes" width="200" /> |

| Statement import | Dark mode | Sign-in |
| :---: | :---: | :---: |
| <img src="docs/screenshots/phone-import.png" alt="Reviewing a bank CSV before importing, with categories filled in from rules" width="200" /> | <img src="docs/screenshots/phone-dark.png" alt="Transactions page in dark mode, with your history first" width="200" /> | <img src="docs/screenshots/phone-login.png" alt="Sign-in page with Google and email options" width="200" /> |

<details>
<summary>More: dark mode on desktop, and the Categories page</summary>
<br />
<img src="docs/screenshots/desktop-dashboard-dark.png" alt="Dashboard on desktop in dark mode" width="880" />
<br /><br />
<img src="docs/screenshots/desktop-categories.png" alt="Categories page with a colour picker, a live icon preview and a transfer category" width="880" />
</details>

<sub>Screenshots use made-up sample data.</sub>

## Features

### Tracking
- **Dashboard**: a greeting by your first name and your **total balance** across your accounts (until you add accounts, the monthly surplus instead: income minus spending, or the shortfall when spending is higher), income and expenses compared with the same days last month (all of last month, for a month that's over), how much of your income you kept, what's in your savings goals, **your priorities**, the month-end forecast, recent transactions and spending by category (each bar in its category's colour; tap one to see its transactions). The 6-month trend, daily spending and goals are one tap away under **More insights**
- **Transactions**: add, edit and delete income and expenses, grouped by day with category icons. Amounts fill in from the right like an ATM, so there's no decimal point to type: `1` `2` `5` `0` is RM 12.50, and phones show the number pad. Tap one for its **details**: full description, amount, date, category, type, where it came from (added by you, imported, recurring) and when it was added, with a link to everything from the same merchant. On a phone your history comes first and **+** opens the form, and edit and delete are in the details, so descriptions get the full width
- **Scan a receipt**: tap **Scan receipt** above the form and take a photo (or pick one). Claude reads the total (the final total after SST and rounding, not the subtotal or the cash you handed over), the date, the shop and a likely category, and fills in the form for you to check before adding it. Your own auto-categorize rules still win. The photo isn't kept. Up to 20 scans with Claude per person a day; after that (or if Claude is unavailable) the receipt is **read on your phone instead**, free and private but less accurate, and the form says so. Needs the one-time setup in [Receipt scanning](#receipt-scanning)
- **Search**: by merchant or by **exact amount** (`12.50` or `RM 12.50`), across every month, this month or **a date range**, combined with category and expense/income filters. Export saves exactly what's found
- **Import bank statements (CSV)**: works with Maybank, CIMB, Touch ’n Go eWallet and other exports. Monetra finds the columns and reads Malaysian dates and amounts (`1,234.50`, `12.00-`, `CR`/`DR`). Before saving you see:
  - a summary: how many will be imported (money in and out), how many are already in Monetra, possible duplicates and lines that couldn't be read
  - **possible duplicates**: lines with the same date and amount as a transaction you already have (typed in, or from another file), left out unless you tick them
  - **why each line was skipped** ("“31/02/2026” isn't a date"), with a **Fix** button to type in what's missing
  - a filter and **one category for many rows at once** (type `SHOPEE`, pick Shopping)

  Afterwards a **reconciliation** shows every line accounted for: imported, duplicates skipped, left out and unreadable, with the income and expenses imported. **Past imports** lists each statement, and a whole import can be removed (with Undo). Importing the same file twice never creates duplicates
- **Recurring transactions**: salary, rent and bills are added every month automatically, or shown on the dashboard to confirm when the amount changes (like TNB). Missed months are caught up, and nothing is ever added twice
- **Transfers and refunds counted correctly**: a category can count as a **transfer** (money moving between your own accounts: into savings, paying a credit card bill whose purchases you already record) so it isn't spending or income, or as a **refund** so it lowers spending instead of looking like income. Savings & Investments, Credit Card Payment, Own Account Transfer and Transfer from Savings are transfers by default, and Refund is a refund. Anything linked to a savings goal is always a transfer, even if its category is later changed or deleted. Every total, budget, chart, the forecast and the budget reminders follow the same rule (`src/lib/flow.ts`, used by `src/lib/totals.ts`), and a test checks they agree across thousands of random months
- **Export to CSV**: download all your data, or exactly what's on screen, for a backup or a spreadsheet. Monetra can import its own export back

- **Accounts and net worth**: add your bank accounts, e-wallets, cash, savings and credit cards with today's balance, and pick the account when you add a transaction (or import a statement). Monetra keeps each balance up to date and shows your **net worth**. Moving money between your own accounts is one **transfer**, not spending; paying a credit card bill from your bank brings the card back towards zero without counting its purchases twice. Deleting an account keeps its transactions (they show “Maybank (deleted)”), and its transfers still count as transfers, not spending. **Undo** brings it back with its balance; a deleted goal comes back with its progress

### Planning
- **Your priorities**: a short list of what needs doing this month, most urgent first, each with one next step: a budget that's over or heading over, spending that may pass your income, a bill waiting to be confirmed, expenses without a category, a goal that's falling behind, and how much you can safely save
- **Month-end forecast**: "at this pace you'll spend about RM X this month" and how much of your income should be left. It says which days it's based on, takes refunds off once instead of treating them as a daily habit, warns when there's under a week of data, and points out a big one-off purchase that's pushing it up (and what it would be without it). The workings, everyday spending and recurring bills kept apart (naming the bills still to come), are one tap away under **How this is worked out**
- **Budgets**: a monthly limit per category with a "today" marker, an estimate for the month end, and **alerts before you go over**. A budget on course to pass its limit says **Heading over** (and by how much), the same as the Dashboard's priorities. Categories without a budget sit together in a short **No budget yet** list, biggest spending first, each with a **Set budget** link
- **Savings goals**: target, deadline and progress, with how much to save each month. Suggests an emergency fund of 3–6 months of your average spending. A transfer into savings (a transaction in a transfer category, a move into a savings account, or a monthly recurring transfer) can **count towards a goal**, so its progress keeps up by itself, including when you edit or delete the transfer
- **Categories and auto-categorization**: new accounts start with 17 expense categories (Food & Drinks, Transportation, Housing, Bills & Utilities, Health & Medical, Insurance, Debt & Loan Payments, Savings & Investments, Credit Card Payment and more) and 9 income categories (Salary, Freelance & Side Income, Business Income, Bonus & Rewards, Investment Returns, Allowance, Refund, Transfer from Savings, Other Income), each with a short description. Older accounts are offered the missing ones on the Categories page. Create, rename and recolour categories, and an icon is picked from the name. Keyword rules (e.g. `PETRONAS` → Transportation, `PRUDENTIAL` → Insurance) categorize new and imported transactions, and every recommended category comes with rules for common Malaysian merchants

### On your phone
- **Installable**: add it to the Home Screen and it opens full screen with a splash screen and a floating tab bar. Every page is reachable from the tab bar, under **More**
- **Offline**: opens instantly with no signal and shows your last-loaded data. Transactions you add offline are saved on the phone and sync when you're back online. You can edit or delete them before they sync, and a sync that's cut off part-way carries on next time without adding anything twice
- **Made for thumbs**: on phones every button and field is at least 40px tall, and form fields use 16px text so iPhones don't zoom in when you tap them. Transactions, Accounts, Savings goals and Auto-categorize show what you have first; their forms open when you tap the button (and Back closes them)
- **Pull to refresh**, and pages that load quickly, because each page downloads only when it's opened

- **Bill and budget reminders**: turn them on under Account and get a phone notification in the morning when a bill is due tomorrow, or a budget is 90% used up (and again if it goes over). Budgets are counted as on the Budgets page, so transfers and goal savings never set one off. Needs a one-time setup, see [Bill reminders](#bill-reminders)

### Comfort and privacy
- **Dark mode**: Light, Dark or System (follows your phone)
- **Plain-language help**: a **?** next to terms like Total balance, Kept from income, Month-end forecast and Your priorities explains them
- **Getting started**: new accounts get a short checklist (first transaction, salary and bills, a budget, a savings goal) that ticks itself off and disappears when done
- **Hide amounts**: one tap turns every RM figure into `RM ••••` for using the app in public
- **Undo** instead of "Are you sure?" for deletes: the message names what was deleted ("Deleted “Uniqlo” · −RM 268.70 · Shopping · 19 Nov 2026") and stays for 10 seconds. Signing out and deleting a category still ask first. Deleting a transfer or refund category says how many of its transactions would then count as plain spending or income, and archiving an account that still holds money (or owes some) says how much your net worth would change
- **Private by design**: Postgres row-level security means every user can only read and write their own data. The copy kept for offline use is deleted when you sign out
- **Accessible charts**: chart colours are checked for colour-blind readers in both light and dark mode, every chart has a "Show as table" view, and status is always shown with an icon and words

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | [React 19](https://react.dev), TypeScript, [Vite](https://vite.dev), React Router |
| UI | [Tailwind CSS v4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) (Radix), [Lucide](https://lucide.dev) icons, [Sonner](https://sonner.emilkowal.ski) toasts, Nunito font |
| Charts and data | [Recharts](https://recharts.org), date-fns, [Papa Parse](https://www.papaparse.com) for CSV |
| Offline | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (Workbox service worker) |
| Testing | [Vitest](https://vitest.dev) |
| Backend | [Supabase](https://supabase.com): Postgres, Auth and row-level security |
| Receipt scanning | [Claude](https://www.anthropic.com/api) (Haiku 5.5) via the [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript), in a Vercel function; [Tesseract.js](https://github.com/naptha/tesseract.js) on the phone as the free fallback |
| Hosting | [Vercel](https://vercel.com), plus a GitHub Actions job that keeps the free Supabase projects awake |

## Getting started

### 1. Requirements

- Node.js **20.19+** or **22.12+**
- A free [Supabase](https://supabase.com) project (or two, to keep a separate staging database, see [Two databases](#two-databases-live-and-staging))

### 2. Set up the database

In the Supabase dashboard, open **SQL Editor → New query**, paste in [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates:

- the tables (`categories`, `transactions`, `category_rules`, `budgets`, `savings_goals`, `recurring_transactions`, `accounts`, `push_subscriptions` and `sent_reminders` for reminders, and `receipt_scans` and `receipt_scan_settings` for receipt scanning's daily limits)
- row-level security, so each user only sees their own rows
- links that stay within one user's records: a transaction, budget or rule can only point at your own category, account or savings goal
- a trigger that gives every new user default categories and merchant rules
- a trigger that keeps transfers counted as transfers when an account they used is deleted
- `deleted_at` on goals and accounts: deleting one hides it, so **Undo** brings it back with every transaction and recurring item still linked

> **Already set up from an older version?** Run [`supabase/migrations/20261127_recurring_transactions.sql`](supabase/migrations/20261127_recurring_transactions.sql) once to add recurring transactions. Until then, the Recurring page shows these steps and the rest of the app works as normal. Run [`supabase/migrations/20261130_more_default_categories.sql`](supabase/migrations/20261130_more_default_categories.sql) too, so new sign-ups start with the full category list, and [`supabase/migrations/20261201_category_kinds.sql`](supabase/migrations/20261201_category_kinds.sql) so categories can count as transfers or refunds (until then every category counts as plain spending or income). For accounts, goal-linked transfers and reminders, also run [`20261202_accounts.sql`](supabase/migrations/20261202_accounts.sql), [`20261203_goal_links.sql`](supabase/migrations/20261203_goal_links.sql) and [`20261204_reminders.sql`](supabase/migrations/20261204_reminders.sql); each page explains the step until it has run. Finally, run [`20261208_same_owner_links.sql`](supabase/migrations/20261208_same_owner_links.sql) so the database itself refuses links to another user's category, account or goal, and then [`20261208_transfers_survive_account_delete.sql`](supabase/migrations/20261208_transfers_survive_account_delete.sql) so deleting an account keeps its transfers counted as transfers. Last, [`20261210_soft_delete_goals_accounts.sql`](supabase/migrations/20261210_soft_delete_goals_accounts.sql) makes deleting a goal or account undoable without losing its progress or balance (until then, deletes work the old way), and [`20261210_receipt_scan_limits.sql`](supabase/migrations/20261210_receipt_scan_limits.sql) adds receipt scanning's daily limits (until then, scanning is switched off rather than unlimited).

### 3. Configure and run

```bash
git clone https://github.com/suhailazmin/Finance-Tracker-Web-App.git
cd Finance-Tracker-Web-App
npm install
cp .env.example .env.local
```

Fill in `.env.local` from **Supabase → Project Settings → API** (use the staging project if you have one, see [Two databases](#two-databases-live-and-staging)):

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

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload (the offline service worker is off here) |
| `npm run build` | Type-check (TypeScript strict mode) and build for production into `dist/`, including the service worker |
| `npm run preview` | Serve the production build locally. Use this to try offline mode |
| `npm run lint` | Lint with Oxlint |
| `npm test` | Run the tests for the money maths: budgets, goal plans, auto-categorize rules, forecasts, offline sync, and a check that every total, chart, budget, forecast, balance and goal agrees across thousands of random months (`npm run test:watch` reruns them as you edit) |
| `npm run test:e2e` | Run the browser tests: the real app in Chromium, at desktop and phone sizes, against a fake database with made-up data, so nothing reaches Supabase. They open every page, add, edit and delete a transaction, open the forms that are folded away on phones, check a budget heading over its limit says so, add to and withdraw from a savings goal, import a statement (twice, to check nothing is added again), check the Dashboard's numbers, greeting, category colours, forecast and desktop layout, and add up a month of more than 1,000 transactions. The first time, run `npx playwright install chromium` |

Every pull request runs the tests, lint, a production build and the browser tests on GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). When a browser test fails, the run's **playwright-report** download shows what the page looked like.

**Keeping packages up to date:** every Monday, [Dependabot](.github/dependabot.yml) opens a pull request into `staging` when a package or GitHub Action has a new version: minor and patch updates together, a major update on its own. CI checks it like any other pull request; merge it if it's green, then publish as usual. Dependabot's separate security alerts are off for this repository; they can be switched on under **Settings → Code security**.

## Deploying

1. Import the repo into [Vercel](https://vercel.com). The Vite preset works as-is.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables, type **Config** (they're built into the page anyway, so Vercel won't save a `VITE_` variable as a secret). To keep a separate test database, see [Two databases](#two-databases-live-and-staging) below.
3. Add the deployed URL to Supabase's **Redirect URLs**.

[`vercel.json`](vercel.json) sends every path except `/api/` to `index.html`, so routes like `/budgets` still work when you refresh the page. When a new version is deployed, open copies of the app show a **Reload** prompt instead of refreshing mid-task.

### From a new feature to the live app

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

**Urgent fix to the live app:** branch from `main`, open the PR straight into `main`, then merge `main` into `staging` so the two don't drift apart.

**Things to know about staging:**
- It has its **own database** (see below), so accounts and data there are separate from the live app. Sign up again on staging; your live sign-in won't work there.
- After a staging deploy, an open copy of the app keeps running the old version until you press **Reload** on the prompt. If staging still shows live data after the database switch, clear the site's data (DevTools → **Application → Storage → Clear site data**).
- Nothing stops a pull request from targeting `main` directly, so check the base branch says `staging` when opening one.

### Two databases: live and staging

There are two Supabase projects, both on the free plan:

| Supabase project | Used by | Vercel environment |
|---|---|---|
| The live project | `main`, the live app | **Production** |
| A staging project (`…-Staging`) | `staging`, every PR preview, and `npm run dev` / `npm run preview` on your computer | **Preview** |

The app finds its database only through `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, so the split is all settings:

1. **Make the staging project:** create a second Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor (that one file includes every migration).
2. **Sign-in settings for staging:** in **Authentication → URL Configuration**, set **Site URL** to the staging address and add these **Redirect URLs**: `https://finance-tracker-web-app-2msr-*-azmin.vercel.app/**` (staging and every PR preview), `http://localhost:5173/**` and `http://localhost:4173/**`. Optionally turn off **Confirm email** under **Sign In / Providers → Email** so test accounts work straight away.
3. **Google sign-in for staging:** in Google Cloud, open the same OAuth client and add `https://<staging-project-id>.supabase.co/auth/v1/callback` to **Authorized redirect URIs** (keep the live one). Then enable **Google** in the staging project's **Sign In / Providers** with that client's ID and a secret.
4. **Vercel:** keep two of each variable, both type **Config**: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production** with the live values, and again for **Preview** with the staging values. `VITE_` values are built into the page, so **redeploy** after changing them.
5. **Your computer:** put the **staging** values in `.env.local`, so local testing never touches real data.

`VITE_VAPID_PUBLIC_KEY` and `ANTHROPIC_API_KEY` apply to both environments. Reminders ([below](#bill-reminders)) are sent only from the live project.

### Keeping the free Supabase projects awake

Supabase pauses free projects after about a week without activity. The workflow in [`.github/workflows/keep-supabase-awake.yml`](.github/workflows/keep-supabase-awake.yml) uses both projects every day so that doesn't happen. People use the live app, so a tiny read-only query is enough there. Staging only gets this check, and Supabase didn't count an anonymous query as activity, so for staging the workflow signs in as a test user, reads that user's rows like the app does, and signs out again. It needs repository secrets, under **Settings → Secrets and variables → Actions**:

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the **live** project.
- `STAGING_SUPABASE_URL` and `STAGING_SUPABASE_ANON_KEY`: the **staging** project. Without them the staging check is skipped with a warning, and staging may pause; if it does, restore it from the Supabase dashboard.
- `STAGING_TEST_EMAIL` and `STAGING_TEST_PASSWORD`: a user that exists only in the **staging** project. Make it in the staging project's **Authentication → Users → Add user → Create new user**, with **Auto Confirm User** ticked, and a long random password. Without these the staging check only reads anonymously, with a warning.

If a run fails, GitHub emails you, which usually means a project was paused. Restore it from the Supabase dashboard.

### Bill reminders

Reminders are phone notifications sent by a GitHub Actions job ([`.github/workflows/reminders.yml`](.github/workflows/reminders.yml) runs [`scripts/send-reminders.ts`](scripts/send-reminders.ts) at 08:37 and 13:37 Malaysia time; GitHub can start scheduled runs late, so the second run catches anything the first missed, and nothing is sent twice). To switch them on:

1. If your database was made before reminders existed, run [`supabase/migrations/20261204_reminders.sql`](supabase/migrations/20261204_reminders.sql) in its SQL Editor. A database made from today's `schema.sql` already has them.
2. Make a key pair: `npx web-push generate-vapid-keys`.
3. In **Vercel → Settings → Environment Variables**, add `VITE_VAPID_PUBLIC_KEY` (type **Config**) with the **public** key for Production and Preview, and redeploy. Putting it in `.env.local` lets you try turning reminders on with `npm run preview`, but that saves to the staging database, and reminders are only sent from the live one.
4. In **GitHub → Settings → Secrets and variables → Actions**, add `SUPABASE_SERVICE_ROLE_KEY` (the **live** project's **Project Settings → API Keys → service_role**), `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
5. In Monetra, open **Account → Reminders → Turn on reminders**. On iPhone, add Monetra to the Home Screen first and open it from there (iOS 16.4 or later).
6. To try it straight away: **GitHub → Actions → Send reminders → Run workflow**.

> The service_role key can read every account's data, so it only goes in GitHub's encrypted secrets: never in the app, `.env.local` or Vercel. The private VAPID key likewise stays in GitHub only.

### Receipt scanning

The **Scan receipt** button sends the photo to a Vercel function, [`api/scan-receipt.ts`](api/scan-receipt.ts), which asks Claude to read it. The function only answers people signed in to your Monetra (it checks their Supabase session first), and the photo is read and then dropped. To switch it on:

1. Create an API key at [console.anthropic.com](https://console.anthropic.com) → **API Keys**, and add some credit under **Billing**.
2. In **Vercel → Settings → Environment Variables**, add `ANTHROPIC_API_KEY` as type **Secret** for Production and Preview (no `VITE_` prefix, so it never reaches the browser), then redeploy.
3. In the Anthropic Console, set a monthly **spend limit** under **Settings → Limits** (US$5 is plenty), and check that **auto-reload** is off under **Billing**. This is the last line of defence if anything gets past the daily limits.
4. If your database was made before the limits existed, run [`20261210_receipt_scan_limits.sql`](supabase/migrations/20261210_receipt_scan_limits.sql) in its SQL Editor. Until then the button says scanning isn't set up.

**Daily limits.** Sign-ups are open, so every scan is counted in Supabase before Claude is asked, including photos it can't read:

| Limit | Default | When it's reached |
|---|---|---|
| Per user, per day | 20 | "You've used today's 20 receipt scans…" |
| Everyone together, per day | 200 | "Receipt scanning has reached its limit for today…" (stops one person with many accounts) |

Days run midnight to midnight, Malaysia time. To change the limits, edit the one row of `receipt_scan_settings` in Supabase's **Table Editor**; it takes effect straight away. Users can't read or change the limits. They can read their own count (not anyone else's) but can't change it: only the database function that checks the limits adds to it. The replies Claude may write are capped, so 200 scans a day costs at most a few US dollars a month.

**When Claude can't be used** (a limit is reached, the account is out of credit or at its spend limit, or Claude is down), the function says so and the app reads the receipt **on the phone** with [Tesseract.js](https://github.com/naptha/tesseract.js) ([`src/lib/ocr.ts`](src/lib/ocr.ts)): free, and the photo never leaves the phone. Simple rules ([`src/lib/receiptText.ts`](src/lib/receiptText.ts)) pick out the TOTAL or JUMLAH (not the subtotal, cash or change), a day-first date and the shop's name, and leave out anything they aren't sure of. It's less accurate than Claude on faded or crumpled receipts and can't suggest a category (your auto-categorize rules still apply), so the form says it was read on the phone. Its files (about 6.5 MB) are served by Monetra itself from `/ocr/`, not a CDN, and are only downloaded by someone who needs them; the language data then stays on the phone. A photo Claude couldn't read isn't retried this way.

Each scan costs about US$0.0004 (a fraction of a sen), so the smallest top-up of US$5 lasts for many thousands of scans. Scanning with Claude doesn't run under `npm run dev` or `npm run preview`, which serve only the app (there it falls back to reading on the phone); use a Vercel preview deployment (or `vercel dev`) to try it.

## Project structure

```text
api/
└── scan-receipt.ts  Vercel function: reads a receipt photo with Claude
scripts/
└── send-reminders.ts  Daily bill and budget reminders (run by GitHub Actions)
src/
├── pages/           Dashboard, Transactions, Import, Recurring, Budgets, Goals, Accounts, Categories, Rules, Account, Login
│                    (each loads on demand)
├── components/      Layout (sidebar + phone tab bar), cards, forms, forecast, pull-to-refresh, dialogs
│   ├── charts/      Cashflow, daily spending and category breakdown
│   └── ui/          shadcn/ui components
├── hooks/           Data hooks (useTransactions, useTransactionSearch, useRecurring, useBudgets, …)
├── lib/             Supabase client and money logic: totals, forecast, account balances, goals, recurring dates,
│                    CSV import/export, categorization rules, offline outbox, theme, hide-amounts, undo
├── auth/            Session context and the route guard
└── assets/          Monetra logos
e2e/                 Browser tests (Playwright), with a fake Supabase and made-up data
supabase/
├── schema.sql       Database tables, security policies and new-user defaults
└── migrations/      Changes for databases created from an older schema
public/              Favicon, app icons and the web app manifest
```
