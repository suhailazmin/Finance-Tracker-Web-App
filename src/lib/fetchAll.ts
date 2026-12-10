// Supabase returns at most 1,000 rows per request (the project's "Max rows" setting), and says
// nothing when it stops there. Anything that adds rows up must read them all, a page at a time.

export const PAGE = 1000

type Reply = { data: unknown; error: { message: string; code?: string } | null }

// Calls `page(from, to)` for rows from–to (use them in .range(from, to)) until a page comes back
// short. Build the query afresh each call, and end its order with a unique column such as id, or
// rows can be skipped or repeated across pages. All or nothing: after an error, no rows.
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Reply>): Promise<{ data: T[]; error: Reply['error'] }> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) return { data: [], error }
    const rows = (data ?? []) as T[]
    all.push(...rows)
    if (rows.length < PAGE) return { data: all, error: null }
  }
}
