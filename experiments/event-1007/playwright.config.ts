import { defineConfig } from '@playwright/test';

// Uses the locally installed Google Chrome (channel: 'chrome'), so no browser download is needed.
export default defineConfig({
  testDir: './reference/tests',
  reporter: [['list']],
  // audit tests start their own Chrome per width; more workers ran out of memory on a 16 GB laptop.
  workers: 3,
  use: { channel: 'chrome', headless: true },
});
