import { defineConfig } from 'vitest/config';

// DB integration tests: need the local stack (pnpm db:start). Run with `pnpm test:db`.
export default defineConfig({
  test: {
    include: ['tests/db/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
