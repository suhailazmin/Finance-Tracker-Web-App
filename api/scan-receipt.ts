// POST /api/scan-receipt: reads a receipt photo with Claude and returns the total, date, shop
// and a suggested category, so the Add transaction form can be filled in for you.
//
// Runs as a Vercel function, so the Anthropic API key stays on the server (Vercel env var
// ANTHROPIC_API_KEY, never VITE_-prefixed). Only signed-in Monetra users can use it: the app
// sends its Supabase access token, checked here before anything is sent to Claude. Each scan
// is counted against daily limits in Supabase first (migrations/20261210_receipt_scan_limits.sql),
// so nobody can run up the Anthropic bill. The photo is read and then dropped; nothing is stored.

import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

// Haiku: reads clear receipts well for a fraction of a sen per scan (about US$0.0004)
const MODEL = 'claude-haiku-5-5'
// a reading is about 150 tokens; the cap bounds what any one scan can cost
const MAX_TOKENS = 2000
// a compressed phone photo is ~0.5 MB; Vercel refuses request bodies over 4.5 MB
const MAX_IMAGE_CHARS = 4_000_000
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
type MediaType = (typeof MEDIA_TYPES)[number]

// What Claude fills in. Structured outputs guarantee this shape; the values are checked below.
const Reading = z.object({
  is_receipt: z.boolean().describe('false if the photo is not a receipt or bill, or the total cannot be read'),
  total: z.number().nullable().describe('the final amount paid, e.g. 23.45'),
  currency: z.string().nullable().describe('ISO code of the currency of the total, e.g. MYR'),
  date: z.string().nullable().describe('purchase date as YYYY-MM-DD'),
  merchant: z.string().nullable().describe('shop or business name, in normal capitalisation'),
  category: z.string().nullable().describe('exactly one name from the category list, or null'),
})
export type Reading = z.infer<typeof Reading>

export type ScanCategory = { id: string; name: string }
// What the app gets back
export type ScanResult = {
  amount: string // "23.45", or '' when there's no usable total
  currency: string // "MYR" unless the receipt says otherwise
  date: string | null // null: keep the date already in the form
  merchant: string
  category_id: string | null
}

const SYSTEM = `You read photos of receipts and bills for a personal finance app in Malaysia.

Total: the final amount the customer paid. Prefer the last grand total, e.g. "TOTAL", "JUMLAH", "Grand Total", "Total (incl. SST)", "Amount Due", "Net Total", after any "Rounding Adj." line. Never use the subtotal, a tax line, the cash tendered ("Cash", "Tunai") or the change ("Change", "Baki"). Give it as a plain number with no currency sign.
Currency: Malaysian receipts are in ringgit (RM), currency "MYR". Only give another code when the receipt clearly shows another currency.
Date: dates on Malaysian receipts are day first (31/12/2026 or 31-12-26). Return YYYY-MM-DD, or null if no date is printed.
Merchant: the shop or business name only, without branch codes, company numbers or addresses, in normal capitalisation (e.g. "99 Speedmart", not "99 SPEED MART SDN BHD (123456-X)").
Category: the one name from the list that best fits what was bought, copied exactly, or null if none fits.
If the photo is not a receipt or bill, or the total can't be read, set is_receipt to false.`

// ---------- pure helpers (tested in src/lib/receiptScan.test.ts) ----------

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

// Claude's reading → what the form uses. Anything doubtful is left out rather than filled in wrong.
export function toScanResult(reading: Reading, categories: ScanCategory[], today: string): ScanResult {
  const total = reading.total
  const amount =
    typeof total === 'number' && Number.isFinite(total) && total > 0 && total < 1_000_000_000
      ? (Math.round(total * 100) / 100).toFixed(2)
      : ''

  const currency = (reading.currency ?? '').trim().toUpperCase().replace(/^RM$/, 'MYR') || 'MYR'

  let date: string | null = null
  const d = reading.date?.trim() ?? ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const parsed = new Date(`${d}T00:00:00Z`)
    // a real calendar day, not in the future (a day's grace for time zones), within 5 years
    const latest = new Date(`${today}T00:00:00Z`)
    latest.setUTCDate(latest.getUTCDate() + 1)
    const earliest = new Date(`${today}T00:00:00Z`)
    earliest.setUTCFullYear(earliest.getUTCFullYear() - 5)
    if (!Number.isNaN(parsed.getTime()) && isoDay(parsed) === d && parsed <= latest && parsed >= earliest) date = d
  }

  const merchant = (reading.merchant ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)

  const wanted = reading.category?.trim().toLowerCase()
  const category_id = (wanted && categories.find((c) => c.name.trim().toLowerCase() === wanted)?.id) || null

  return { amount, currency, date, merchant, category_id }
}

type Body = { image: string; mediaType: MediaType; categories: ScanCategory[]; today: string }

// The request body, or a message saying what's wrong with it
export function readBody(body: unknown): Body | string {
  if (!body || typeof body !== 'object') return 'Send the photo as JSON.'
  const b = body as Record<string, unknown>
  if (typeof b.image !== 'string' || b.image.length < 100) return 'No photo was sent.'
  if (b.image.length > MAX_IMAGE_CHARS) return 'That photo is too large. Try again with a smaller one.'
  if (!/^[A-Za-z0-9+/]+=*$/.test(b.image)) return 'The photo wasn’t sent correctly.'
  if (!MEDIA_TYPES.includes(b.mediaType as MediaType)) return 'Send a JPEG, PNG or WebP photo.'
  const today = typeof b.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : isoDay(new Date())
  const categories = (Array.isArray(b.categories) ? b.categories : [])
    .filter((c): c is ScanCategory => !!c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim() !== '')
    .slice(0, 100)
    .map((c) => ({ id: c.id.slice(0, 64), name: c.name.trim().slice(0, 60) }))
  return { image: b.image, mediaType: b.mediaType as MediaType, categories, today }
}

// When Claude can't be used (a limit, no credit, an outage), the reply says why in `onDevice`,
// and the app reads the receipt on the phone instead (src/lib/ocr.ts). Not for a bad photo:
// if Claude couldn't read it, plain text recognition won't either.
const UNAVAILABLE = 'Scanning with Claude isn’t available right now'
export type Refusal = { status: number; error: string; onDevice?: string }

// What use_receipt_scan() answered → null to go ahead, or the reply to send instead
export type Allowance = { allowed?: boolean; reason?: string; limit?: number; used?: number }
export function refusal(allowance: Allowance | null, error: { code?: string; message?: string } | null): Refusal | null {
  if (error) {
    // the limits migration hasn't run: refuse rather than scan without limits
    const missing = error.code === 'PGRST202' || error.code === '42883' || /use_receipt_scan/.test(error.message ?? '')
    return missing
      ? { status: 503, error: 'Receipt scanning isn’t set up yet: run the receipt scan limits migration in Supabase.', onDevice: UNAVAILABLE }
      : { status: 503, error: 'Couldn’t check today’s receipt scans. Try again in a minute.', onDevice: UNAVAILABLE }
  }
  if (allowance?.allowed) return null
  switch (allowance?.reason) {
    case 'user_limit':
      return {
        status: 429,
        error: `You’ve used today’s ${allowance.limit} receipt scans. You can scan again tomorrow, or enter this one yourself.`,
        onDevice: `You’ve used today’s ${allowance.limit} scans with Claude`,
      }
    case 'everyone_limit':
      return {
        status: 429,
        error: 'Receipt scanning has reached its limit for today. You can scan again tomorrow, or enter this one yourself.',
        onDevice: 'Scanning with Claude has reached its limit for today',
      }
    case 'signed_out':
      return { status: 401, error: 'Sign in again to scan receipts.' }
    default:
      return { status: 503, error: 'Couldn’t check today’s receipt scans. Try again in a minute.', onDevice: UNAVAILABLE }
  }
}

// ---------- the function ----------

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const fail = (status: number, error: string, onDevice?: string) => json(status, onDevice ? { error, onDevice } : { error })

// A Supabase client acting as the signed-in user, or null if they aren't signed in. Uses the
// same public Supabase URL and key as the app, so row-level security applies as usual.
async function signedIn(request: Request): Promise<SupabaseClient | null> {
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1]
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!token || !url || !key) return null
  const supabase = createClient(new URL(url).origin, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data, error } = await supabase.auth.getUser(token)
  return !error && data.user ? supabase : null
}

export async function POST(request: Request): Promise<Response> {
  const supabase = await signedIn(request)
  if (!supabase) return fail(401, 'Sign in again to scan receipts.')
  if (!process.env.ANTHROPIC_API_KEY) return fail(503, 'Receipt scanning isn’t set up yet: add ANTHROPIC_API_KEY in Vercel.', UNAVAILABLE)

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return fail(400, 'Send the photo as JSON.')
  }
  const body = readBody(raw)
  if (typeof body === 'string') return fail(400, body)

  // counted before Claude is asked: a photo it can't read costs the same as one it can
  const { data: allowance, error: allowanceError } = await supabase.rpc('use_receipt_scan')
  const refused = refusal(allowance as Allowance | null, allowanceError)
  if (refused) {
    if (refused.status === 503) console.error('scan-receipt: limits', allowanceError?.code, allowanceError?.message)
    return fail(refused.status, refused.error, refused.onDevice)
  }

  const list = body.categories.length ? body.categories.map((c) => `- ${c.name}`).join('\n') : '(none: set category to null)'
  const client = new Anthropic()
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: body.mediaType, data: body.image } },
            { type: 'text', text: `Today is ${body.today}.\n\nExpense categories:\n${list}\n\nRead this receipt.` },
          ],
        },
      ],
      // reading a receipt is quick work: low effort keeps it fast and cheap
      output_config: { effort: 'low', format: zodOutputFormat(Reading) },
    })

    if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens' || !response.parsed_output) {
      return fail(422, 'Couldn’t read that photo. Try again, or enter it yourself.')
    }
    const reading = response.parsed_output
    const result = toScanResult(reading, body.categories, body.today)
    if (!reading.is_receipt || !result.amount) {
      return fail(422, 'Couldn’t find a total on that photo. Make sure the whole receipt is in the picture, or enter it yourself.')
    }
    return json(200, result)
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return fail(429, 'Too many scans just now. Try again in a minute.', 'Claude is busy right now')
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return fail(503, 'Receipt scanning isn’t set up right: check ANTHROPIC_API_KEY in Vercel.', UNAVAILABLE)
    }
    if (error instanceof Anthropic.BadRequestError) {
      console.error('scan-receipt: bad request', error.message)
      // the API has no separate error type for an empty balance or a reached spend limit
      if (/credit balance|usage limit|spend limit/i.test(error.message)) {
        return fail(503, 'Receipt scanning is paused: the Anthropic account is out of credit or at its spend limit.', 'Scanning with Claude is paused')
      }
      return fail(422, 'Couldn’t read that photo. Try another one, or enter it yourself.')
    }
    if (error instanceof Anthropic.APIError) {
      console.error('scan-receipt: API error', error.status, error.message)
      return fail(502, 'Receipt scanning is unavailable right now. Try again later.', 'Claude is unavailable right now')
    }
    // the reply wasn't the expected JSON (e.g. Claude declined and wrote nothing)
    if (error instanceof Anthropic.AnthropicError) {
      console.error('scan-receipt: unreadable reply', error.message)
      return fail(422, 'Couldn’t read that photo. Try again, or enter it yourself.')
    }
    console.error('scan-receipt:', error)
    return fail(500, 'Something went wrong reading that photo.')
  }
}
