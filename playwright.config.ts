import { defineConfig } from '@playwright/test';

// E2E against `next dev` + the local Supabase stack (pnpm db:start; node scripts/dev/local-env.mjs).
// Local Chrome only (no browser download). One worker: tests share the local DB.
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 90_000,
  // next dev compiles a route on first hit; give assertions room for that
  expect: { timeout: 20_000 },
  use: { baseURL: 'http://127.0.0.1:3000', channel: 'chrome', headless: true },
  webServer: {
    command: 'pnpm --filter @carlens/web exec next dev -p 3000 -H 127.0.0.1',
    url: 'http://127.0.0.1:3000/login',
    reuseExistingServer: true,
    timeout: 180_000,
    // F2-1: a long run compiles every route in one dev process; the default heap ran out mid-run (ERR_CONNECTION_REFUSED)
    env: { NODE_OPTIONS: '--max-old-space-size=6144' },
  },
});
