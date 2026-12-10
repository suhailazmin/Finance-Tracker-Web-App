import { beforeEach, describe, expect, it, vi } from 'vitest'

// The receipt-scan function (api/scan-receipt.ts) with Supabase and Claude faked: a scan is
// counted before Claude is asked, and once a daily limit is reached Claude is never asked at all.

const fake = vi.hoisted(() => ({
  rpcCalls: 0,
  allowance: { data: { allowed: true, used: 1, limit: 20 } as unknown, error: null as null | { code: string; message: string } },
  claudeCalls: [] as { max_tokens: number }[],
  unreadable: false,
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) =>
        token === 'good' ? { data: { user: { id: 'u1' } }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } },
    },
    rpc: async (name: string) => {
      expect(name).toBe('use_receipt_scan')
      fake.rpcCalls++
      return fake.allowance
    },
  }),
}))
vi.mock('@anthropic-ai/sdk/helpers/zod', () => ({ zodOutputFormat: () => ({}) }))
vi.mock('@anthropic-ai/sdk', () => {
  class Anthropic {
    messages = {
      parse: async (params: { max_tokens: number }) => {
        fake.claudeCalls.push(params)
        return {
          stop_reason: 'end_turn',
          parsed_output: { is_receipt: !fake.unreadable, total: 12.5, currency: 'MYR', date: '2026-12-09', merchant: 'Kedai', category: null },
        }
      },
    }
  }
  return { default: Anthropic }
})

const { POST, refusal } = await import('../../api/scan-receipt.ts')

const scan = (token = 'good', body: unknown = { image: 'A'.repeat(200), mediaType: 'image/jpeg', categories: [], today: '2026-12-10' }) =>
  POST(
    new Request('http://localhost/api/scan-receipt', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )

beforeEach(() => {
  process.env.VITE_SUPABASE_URL = 'https://example.supabase.co'
  process.env.VITE_SUPABASE_ANON_KEY = 'public-key'
  process.env.ANTHROPIC_API_KEY = 'test-key'
  fake.rpcCalls = 0
  fake.claudeCalls = []
  fake.unreadable = false
  fake.allowance = { data: { allowed: true, used: 1, limit: 20 }, error: null }
})

describe('receipt scan limits', () => {
  it('counts the scan, then reads it, with a capped reply length', async () => {
    const res = await scan()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ amount: '12.50', merchant: 'Kedai' })
    expect(fake.rpcCalls).toBe(1)
    expect(fake.claudeCalls).toHaveLength(1)
    expect(fake.claudeCalls[0].max_tokens).toBe(2000)
  })

  it('stops at your daily limit without asking Claude', async () => {
    fake.allowance = { data: { allowed: false, reason: 'user_limit', limit: 20 }, error: null }
    const res = await scan()
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toMatch(/used today’s 20 receipt scans/)
    // the app then reads it on the phone instead
    expect(body.onDevice).toBe('You’ve used today’s 20 scans with Claude')
    expect(fake.claudeCalls).toHaveLength(0)
  })

  it('stops at the limit for everyone without asking Claude', async () => {
    fake.allowance = { data: { allowed: false, reason: 'everyone_limit', limit: 200 }, error: null }
    const res = await scan()
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toMatch(/reached its limit for today/)
    expect(body.onDevice).toMatch(/limit for today/)
    expect(fake.claudeCalls).toHaveLength(0)
  })

  it('refuses to scan when the limits aren’t set up, rather than scanning without them', async () => {
    fake.allowance = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.use_receipt_scan without parameters' } }
    const res = await scan()
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/isn’t set up yet/)
    expect(fake.claudeCalls).toHaveLength(0)
  })

  it('refuses when the count can’t be checked', async () => {
    fake.allowance = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }
    expect((await scan()).status).toBe(503)
    fake.allowance = { data: { unexpected: true }, error: null }
    expect((await scan()).status).toBe(503)
    expect(fake.claudeCalls).toHaveLength(0)
  })

  it('doesn’t count requests that never reach Claude', async () => {
    expect((await scan('bad')).status).toBe(401)
    expect((await scan('good', { image: 'too short' })).status).toBe(400)
    expect(fake.rpcCalls).toBe(0)
    expect(fake.claudeCalls).toHaveLength(0)
  })

  it('offers reading on the phone only when Claude can’t be used, not for a bad photo or a signed-out user', async () => {
    fake.allowance = { data: null, error: { code: 'PGRST202', message: 'use_receipt_scan missing' } }
    expect((await (await scan()).json()).onDevice).toBeTruthy()
    fake.allowance = { data: { allowed: true, used: 1, limit: 20 }, error: null }
    fake.unreadable = true
    const unreadable = await scan()
    expect(unreadable.status).toBe(422)
    expect((await unreadable.json()).onDevice).toBeUndefined()
    expect((await (await scan('bad')).json()).onDevice).toBeUndefined()
  })
})

describe('refusal', () => {
  it('lets an allowed scan through', () => {
    expect(refusal({ allowed: true, used: 3, limit: 20 }, null)).toBeNull()
  })
  it('says who is signed out', () => {
    expect(refusal({ allowed: false, reason: 'signed_out' }, null)).toEqual({ status: 401, error: 'Sign in again to scan receipts.' })
  })
  it('spots the missing function by its name as well as its code', () => {
    expect(refusal(null, { code: '42883', message: 'function public.use_receipt_scan() does not exist' })?.error).toMatch(/set up/)
  })
})
