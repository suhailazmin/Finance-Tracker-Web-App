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
  <img src="docs/screenshots/desktop-dashboard.png" alt="Monetra dashboard on desktop: the sidebar, a greeting and your total balance, stat tiles, your priorities and the month-end forecast" width="900" />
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
<summary>More: the Transactions table, dark mode on desktop, and the Categories page</summary>
<br />
<img src="docs/screenshots/desktop-transactions.png" alt="Transactions on desktop: a sortable table with search, Category, Type and Dates filters, and a menu on each row" width="880" />
<br /><br />
<img src="docs/screenshots/desktop-dashboard-dark.png" alt="Dashboard on desktop in dark mode" width="880" />
<br /><br />
<img src="docs/screenshots/desktop-categories.png" alt="Categories page: expense and income categories side by side, with a transfer category and suggested categories to add" width="880" />
</details>

<sub>Screenshots use made-up sample data.</sub>

## Features

- **Dashboard**: your total balance, what needs doing this month, a month-end forecast and where your money went
- **Quick entry**: amounts type in like an ATM, or **scan a receipt** and Claude fills in the form
- **Bank statement import (CSV)**: Maybank, CIMB, Touch ’n Go and more, with duplicates caught and every line accounted for
- **Search** by merchant or exact amount, across any dates, and export what you find
- **Recurring** salary, rent and bills, added for you or confirmed first
- **Accounts and net worth**, with transfers and card payments counted once, not as spending
- **Budgets** that warn you before you go over, and **savings goals** that keep up by themselves
- **Categories and keyword rules** that sort new and imported transactions for you
- **Made for your phone**: installs to the Home Screen, works offline, and sends bill and budget reminders
- **Private and calm**: only you can see your data, one tap hides every amount, and deletes can be undone

Every feature in detail: [docs/features.md](docs/features.md).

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

## Run it yourself

You need Node.js **20.19+** or **22.12+** and a free [Supabase](https://supabase.com) project.

1. In Supabase, open **SQL Editor → New query**, paste in [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
2. Clone and install:
   ```bash
   git clone https://github.com/suhailazmin/Finance-Tracker-Web-App.git
   cd Finance-Tracker-Web-App
   npm install
   cp .env.example .env.local
   ```
3. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` from **Supabase → Project Settings → API** (the publishable/anon key, never the service_role key).
4. Run `npm run dev` and open http://localhost:5173.

Sign-in settings, updating an older database, the scripts and tests: [docs/setup.md](docs/setup.md).

## Documentation

| Guide | What's in it |
| --- | --- |
| [Features](docs/features.md) | Everything Monetra does, in detail |
| [Setup](docs/setup.md) | Running it locally: the database, migrations for older databases, sign-in settings, scripts, tests, CI, Dependabot and the project structure |
| [Deploying](docs/deploying.md) | Vercel, the feature → `staging` → `main` workflow, protected branches, the live and staging databases, and keeping Supabase awake |
| [Bill reminders](docs/reminders.md) | Turning on phone notifications for bills and budgets |
| [Receipt scanning](docs/receipt-scanning.md) | The Claude API key, spend limits, daily scan limits and the on-phone fallback |
