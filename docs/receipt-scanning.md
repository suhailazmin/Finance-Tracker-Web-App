# Receipt scanning

[← Back to the README](../README.md)

The **Scan receipt** button sends the photo to a Vercel function, [`api/scan-receipt.ts`](../api/scan-receipt.ts), which asks Claude to read it. The function only answers people signed in to your Monetra (it checks their Supabase session first), and the photo is read and then dropped. To switch it on:

1. Create an API key at [console.anthropic.com](https://console.anthropic.com) → **API Keys**, and add some credit under **Billing**.
2. In **Vercel → Settings → Environment Variables**, add `ANTHROPIC_API_KEY` as type **Secret** for Production and Preview (no `VITE_` prefix, so it never reaches the browser), then redeploy.
3. In the Anthropic Console, set a monthly **spend limit** under **Settings → Limits** (US$5 is plenty), and check that **auto-reload** is off under **Billing**. This is the last line of defence if anything gets past the daily limits.
4. If your database was made before the limits existed, run [`20261210_receipt_scan_limits.sql`](../supabase/migrations/20261210_receipt_scan_limits.sql) in its SQL Editor. Until then the button says scanning isn't set up.

**Daily limits.** Sign-ups are open, so every scan is counted in Supabase before Claude is asked, including photos it can't read:

| Limit | Default | When it's reached |
|---|---|---|
| Per user, per day | 20 | "You've used today's 20 receipt scans…" |
| Everyone together, per day | 200 | "Receipt scanning has reached its limit for today…" (stops one person with many accounts) |

Days run midnight to midnight, Malaysia time. To change the limits, edit the one row of `receipt_scan_settings` in Supabase's **Table Editor**; it takes effect straight away. Users can't read or change the limits. They can read their own count (not anyone else's) but can't change it: only the database function that checks the limits adds to it. The replies Claude may write are capped, so 200 scans a day costs at most a few US dollars a month.

**When Claude can't be used** (a limit is reached, the account is out of credit or at its spend limit, or Claude is down), the function says so and the app reads the receipt **on the phone** with [Tesseract.js](https://github.com/naptha/tesseract.js) ([`src/lib/ocr.ts`](../src/lib/ocr.ts)): free, and the photo never leaves the phone. Simple rules ([`src/lib/receiptText.ts`](../src/lib/receiptText.ts)) pick out the TOTAL or JUMLAH (not the subtotal, cash or change), a day-first date and the shop's name, and leave out anything they aren't sure of. It's less accurate than Claude on faded or crumpled receipts and can't suggest a category (your auto-categorize rules still apply), so the form says it was read on the phone. Its files (about 6.5 MB) are served by Monetra itself from `/ocr/`, not a CDN, and are only downloaded by someone who needs them; the language data then stays on the phone. A photo Claude couldn't read isn't retried this way.

Each scan costs about US$0.0004 (a fraction of a sen), so the smallest top-up of US$5 lasts for many thousands of scans. Scanning with Claude doesn't run under `npm run dev` or `npm run preview`, which serve only the app (there it falls back to reading on the phone); use a Vercel preview deployment (or `vercel dev`) to try it.
