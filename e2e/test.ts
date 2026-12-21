// Shared setup for every browser test: a made-up Supabase project answered by the fake database,
// the clock fixed at 11 December 2026 in Kuala Lumpur, and a signed-in test user. A test fails if
// the page throws an error, even one nobody sees.
// Fixtures hand over with provide() rather than the usual use(), so the React hooks lint rule
// doesn't mistake them for hooks.
import { test as base, expect } from '@playwright/test'
import { makeFakeDb, type FakeDb, type Tables } from './fakeDb'
import { sampleData, TODAY } from './sampleData'

// The app is built for the tests with this address (see playwright.config.ts), so even a request
// the fake database didn't expect can't reach a real project
export const FAKE_SUPABASE_URL = 'https://e2etestfakeproject00.supabase.co'
const REF = new URL(FAKE_SUPABASE_URL).hostname.split('.')[0]

type Options = {
  data: Tables // what's in the database when the test starts
  maxRows: number // Supabase's "Max rows" setting
  signedIn: boolean
  missingColumns: string[] // columns a migration hasn't added yet
}

export const test = base.extend<Options & { db: FakeDb }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright needs the fixtures argument destructured
  data: [async ({}, provide) => provide(sampleData()), { option: true }],
  maxRows: [1000, { option: true }],
  signedIn: [true, { option: true }],
  missingColumns: [[], { option: true }],

  db: async ({ context, data, maxRows, missingColumns }, provide) => {
    const db = makeFakeDb(data, { maxRows, missingColumns })
    // anything that isn't the app itself or the fake Supabase project is refused
    await context.route(
      (url) => !['localhost', '127.0.0.1'].includes(url.hostname) && !url.hostname.endsWith('.supabase.co'),
      (route) => route.abort(),
    )
    await context.route(/\.supabase\.co\//, (route) =>
      route.request().url().includes('/auth/v1/')
        ? route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
        : db.handle(route),
    )
    await provide(db)
  },

  page: async ({ page, db, signedIn }, provide) => {
    void db // set up the fake database before the page loads anything
    await page.clock.setFixedTime(new Date(TODAY))
    await page.addInitScript(
      ([ref, signedIn]) => {
        sessionStorage.setItem('monetra:splash-seen', '1')
        if (!signedIn) return
        const user = { id: 'user-1', aud: 'authenticated', role: 'authenticated', email: 'aisyah@example.com', app_metadata: { providers: ['email'] }, user_metadata: {} }
        const session = { access_token: 'test', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'test', user }
        localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session))
      },
      [REF, signedIn] as const,
    )
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await provide(page)
    expect(errors, 'errors thrown by the page').toEqual([])
  },
})

export { expect }

// Phone or desktop, from the project the test runs in
export const isPhone = (testInfo: { project: { name: string } }) => testInfo.project.name === 'phone'
