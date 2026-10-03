// Sign in a SYNTHETIC local editor through the magic link (Mailpit) and save the browser session for screenshots.
// Usage: node scripts/dev/login-state.ts [--base http://127.0.0.1:3000] [--role EDITOR|ADMIN] [--out .auth/editor.json]
// Local stack only. .auth/ is git-ignored.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ensureUser, loginViaMagicLink } from '../../tests/e2e/auth.ts';

const args = process.argv.slice(2);
const opt = (n: string, d: string) => (args.includes(n) ? args[args.indexOf(n) + 1]! : d);
const base = opt('--base', 'http://127.0.0.1:3000');
const role = opt('--role', 'EDITOR') === 'ADMIN' ? 'ADMIN' : 'EDITOR';
const out = path.resolve(opt('--out', `.auth/${role.toLowerCase()}.json`));
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(base)) { console.error('login-state: local URLs only'); process.exitCode = 1; }
else {
  const email = await ensureUser(`snap-${role.toLowerCase()}`, role);
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ baseURL: base });
  await loginViaMagicLink(await ctx.newPage(), email, '/admin');
  mkdirSync(path.dirname(out), { recursive: true });
  await ctx.storageState({ path: out });
  await browser.close();
  console.log(`login-state: saved ${path.relative(process.cwd(), out)} (SYNTHETIC ${role})`);
}
