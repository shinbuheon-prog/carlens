// `prepare` (runs on pnpm install): point git at .githooks so the honesty guard runs before each commit (00 D-113).
// Skipped quietly where there is no git checkout (Vercel / CI builds), so it can never fail an install.
import { execFileSync } from 'node:child_process';

if (!process.env.CI && !process.env.VERCEL) {
  try { execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' }); } catch { /* not a git checkout */ }
}
