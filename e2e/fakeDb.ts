// An in-memory stand-in for the Supabase REST API (PostgREST), so the browser tests never reach a
// real project. It answers what the app sends: select filters (eq, neq, gt, gte, lt, lte, is.null,
// in, ilike, or), order, offset and limit, exact counts, insert and upsert (duplicates on
// import_hash), update and delete (with the category cascades the schema has).
//
// maxRows works like Supabase's "Max rows" setting: a read returns at most this many rows, so a
// test can check that the app pages through anything longer.
//
// missingColumns acts like a database a migration hasn't reached yet: reading, writing or filtering
// on one of these columns fails the way PostgREST does.
import type { Route } from '@playwright/test'

export type Row = Record<string, unknown>
export type Tables = Record<string, Row[]>
export type LoggedRequest = { method: string; table: string; search: string; body: string | null }

const RESERVED = ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']

// Postgres compares numbers as numbers (12.5 = 12.50) and dates as text
function compare(x: unknown, value: string): number {
  if (typeof x === 'number') return x - Number(value)
  return String(x ?? '').localeCompare(value)
}

function likePattern(value: string): RegExp {
  // PostgREST LIKE: % (or *) is any run of characters, _ is one, a backslash escapes
  let re = ''
  for (let i = 0; i < value.length; i++) {
    const c = value[i]
    if (c === '\\' && i + 1 < value.length) re += value[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    else if (c === '%' || c === '*') re += '.*'
    else if (c === '_') re += '.'
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`, 'is')
}

function matches(row: Row, key: string, raw: string): boolean {
  const [op, ...rest] = raw.split('.')
  const value = rest.join('.')
  const x = row[key]
  switch (op) {
    case 'eq':
      return typeof x === 'number' ? value !== '' && Number(value) === x : String(x) === value
    case 'neq':
      return String(x) !== value
    case 'gt':
      return compare(x, value) > 0
    case 'gte':
      return compare(x, value) >= 0
    case 'lt':
      return compare(x, value) < 0
    case 'lte':
      return compare(x, value) <= 0
    case 'is':
      return value === 'null' ? x === null || x === undefined : String(x) === value
    case 'in':
      return value
        .replace(/^\(|\)$/g, '')
        .split(',')
        .map((s) => s.replace(/^"|"$/g, ''))
        .includes(String(x))
    case 'ilike':
      return likePattern(value).test(String(x ?? ''))
    default:
      return true
  }
}

// or=(col.op.value,col.op.value): any one may match
const anyOf = (row: Row, value: string) =>
  value
    .replace(/^\(|\)$/g, '')
    .split(',')
    .some((part) => {
      const [col, ...rest] = part.split('.')
      return matches(row, col, rest.join('.'))
    })

const filter = (rows: Row[], params: URLSearchParams) =>
  rows.filter((r) => [...params].every(([k, v]) => RESERVED.includes(k) || (k === 'or' ? anyOf(r, v) : matches(r, k, v))))

function ordered(rows: Row[], order: string | null): Row[] {
  if (!order) return rows
  const keys = order.split(',').map((o) => o.split('.'))
  return [...rows].sort((a, b) => {
    for (const [k, dir] of keys) {
      const c = String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true })
      if (c) return dir === 'desc' ? -c : c
    }
    return 0
  })
}

export function makeFakeDb(tables: Tables, { maxRows = 1000, missingColumns = [] }: { maxRows?: number; missingColumns?: string[] } = {}) {
  let nextId = 5000
  const log: LoggedRequest[] = []

  async function handle(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    if (!url.pathname.includes('/rest/v1/')) return route.abort()
    const table = url.pathname.split('/').pop() ?? ''
    const headers = { 'access-control-expose-headers': 'content-range', 'access-control-allow-origin': '*' }
    const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', headers: { ...headers, ...extra }, body: JSON.stringify(body) })

    tables[table] ??= []
    const method = req.method()
    const prefer = req.headers()['prefer'] ?? ''
    log.push({ method, table, search: decodeURIComponent(url.search), body: req.postData() })

    const missing = missingColumns.find(
      (c) =>
        url.searchParams.has(c) ||
        (url.searchParams.get('select') ?? '').split(',').includes(c) ||
        ([] as Row[]).concat(JSON.parse(req.postData() || '[]')).some((b) => c in b),
    )
    if (missing) {
      return method === 'POST' || method === 'PATCH'
        ? json(400, { code: 'PGRST204', message: `Could not find the '${missing}' column of '${table}' in the schema cache` })
        : json(400, { code: '42703', message: `column ${table}.${missing} does not exist` })
    }

    if (method === 'GET' || method === 'HEAD') {
      let rows = ordered(filter(tables[table], url.searchParams), url.searchParams.get('order'))
      const total = rows.length
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 0)
      rows = rows.slice(offset, limit ? offset + limit : undefined).slice(0, maxRows)
      const range: Record<string, string> = prefer.includes('count=exact')
        ? { 'content-range': `${offset}-${Math.max(offset, offset + rows.length - 1)}/${total}` }
        : {}
      if (method === 'HEAD') return route.fulfill({ status: 200, headers: { ...headers, ...range }, body: '' })
      return json(200, rows, range)
    }

    if (method === 'POST') {
      const body = ([] as Row[]).concat(JSON.parse(req.postData() ?? '[]'))
      const sameName = (b: Row) => tables.categories?.some((r) => String(r.name).toLowerCase() === String(b.name).toLowerCase())
      if (table === 'categories' && body.some(sameName)) {
        return json(409, { code: '23505', message: 'duplicate key value violates unique constraint' })
      }
      const inserted: Row[] = []
      for (const b of body) {
        const existing = b.import_hash ? tables[table].find((r) => r.import_hash === b.import_hash) : undefined
        if (existing) {
          if (prefer.includes('ignore-duplicates')) continue
          if (prefer.includes('merge-duplicates')) {
            Object.assign(existing, b)
            inserted.push(existing)
            continue
          }
          return json(409, { code: '23505', message: 'duplicate key value violates unique constraint' })
        }
        const row = { id: `n${nextId++}`, created_at: new Date().toISOString(), ...b }
        tables[table].push(row)
        inserted.push(row)
      }
      return json(201, prefer.includes('return=representation') ? inserted : [])
    }

    if (method === 'PATCH') {
      const patch = JSON.parse(req.postData() ?? '{}') as Row
      for (const r of filter(tables[table], url.searchParams)) Object.assign(r, patch)
      return route.fulfill({ status: 204, headers, body: '' })
    }

    if (method === 'DELETE') {
      const gone = filter(tables[table], url.searchParams)
      tables[table] = tables[table].filter((r) => !gone.includes(r))
      if (table === 'categories') {
        const ids = gone.map((g) => g.id)
        for (const t of tables.transactions ?? []) if (ids.includes(t.category_id)) t.category_id = null
        tables.budgets = (tables.budgets ?? []).filter((b) => !ids.includes(b.category_id))
        tables.category_rules = (tables.category_rules ?? []).filter((b) => !ids.includes(b.category_id))
      }
      if (prefer.includes('return=representation')) return json(200, gone)
      return route.fulfill({ status: 204, headers, body: '' })
    }

    return route.abort()
  }

  return { handle, log, tables }
}

export type FakeDb = ReturnType<typeof makeFakeDb>
