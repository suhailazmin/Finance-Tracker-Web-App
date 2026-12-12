// Browser tests (npm run test:e2e): the real app, built and served locally, with every Supabase
// request answered by a fake database (e2e/fakeDb.ts). Nothing reaches a real project.
import { defineConfig } from '@playwright/test'

const PORT = 4174
// must match FAKE_SUPABASE_URL in e2e/test.ts (not imported, so the config stays standalone)
const FAKE_SUPABASE_URL = 'https://e2etestfakeproject00.supabase.co'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts', // not *.test.ts, which Vitest runs
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // pages load their code on demand; with many browsers at once that can take a few seconds
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'Asia/Kuala_Lumpur',
    locale: 'en-MY',
    reducedMotion: 'reduce', // numbers appear at once instead of counting up
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  // A production build of its own (in dist-e2e, so your dist is left alone) that points at the
  // made-up Supabase address. Environment variables win over .env.local, so your real project's
  // address never gets into this build.
  webServer: {
    command: `vite build --outDir dist-e2e --emptyOutDir && vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: 'e2e-fake-anon-key',
      VITE_VAPID_PUBLIC_KEY: '',
    },
  },
})
