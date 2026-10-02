import { defineConfig } from '@playwright/test';

// Uses the locally installed Google Chrome (channel: 'chrome'), so no browser download is needed.
export default defineConfig({
  testDir: './reference/tests',
  reporter: [['list']],
  use: { channel: 'chrome', headless: true },
});
