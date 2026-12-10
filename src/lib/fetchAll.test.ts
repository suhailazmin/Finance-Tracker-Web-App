import { describe, expect, it, vi } from 'vitest'
import { fetchAll, PAGE } from './fetchAll'

// a table of `n` rows served the way Supabase does: at most 1,000 per request
const table = (n: number) => {
  const rows = Array.from({ length: n }, (_, i) => ({ id: i }))
  return vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, Math.min(to + 1, from + PAGE)), error: null }))
}

describe('fetchAll', () => {
  it('reads past the 1,000 rows one request returns', async () => {
    const page = table(2500)
    const { data, error } = await fetchAll<{ id: number }>(page)
    expect(error).toBeNull()
    expect(data).toHaveLength(2500)
    expect(data.map((r) => r.id)).toEqual([...Array(2500).keys()])
    expect(page.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
  })

  it('makes one request when everything fits', async () => {
    const page = table(40)
    expect((await fetchAll(page)).data).toHaveLength(40)
    expect(page).toHaveBeenCalledTimes(1)
  })

  it('asks once more when the last page is exactly full', async () => {
    const page = table(2000)
    expect((await fetchAll(page)).data).toHaveLength(2000)
    expect(page).toHaveBeenCalledTimes(3)
  })

  it('handles an empty table and a null reply', async () => {
    expect((await fetchAll(table(0))).data).toEqual([])
    expect((await fetchAll(async () => ({ data: null, error: null }))).data).toEqual([])
  })

  it('gives no rows, rather than part of them, when a page fails', async () => {
    const failure = { message: 'connection lost', code: '08006' }
    const page = vi.fn(async (from: number) => (from === 0 ? { data: Array(PAGE).fill({}), error: null } : { data: null, error: failure }))
    const { data, error } = await fetchAll(page)
    expect(data).toEqual([])
    expect(error).toBe(failure)
  })
})
