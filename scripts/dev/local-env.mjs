// Write apps/web/.env.local for the LOCAL stack from `supabase status -o env` (git-ignored, keys never printed).
// Usage: node scripts/dev/local-env.mjs [--site http://127.0.0.1:3000]
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const site = args.includes('--site') ? args[args.indexOf('--site') + 1] : 'http://127.0.0.1:3000';
let out;
try {
  out = execFileSync('supabase', ['status', '-o', 'env'], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
} catch {
  console.error('local-env: local Supabase is not running (pnpm db:start)');
  process.exit(1);
}
const get = (k) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
const url = get('API_URL');
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) { console.error(`local-env: ${url} is not a local URL; refusing`); process.exit(1); }
const file = path.join(ROOT, 'apps', 'web', '.env.local');
const keep = existsSync(file)
  ? readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l && !/^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SITE_URL)=/.test(l))
  : [];
// local preview-link secret (D-19): random per machine, kept if it already exists
const prevSecret = keep.find((l) => l.startsWith('PREVIEW_TOKEN_SECRET='));
const secretLine = prevSecret ?? `PREVIEW_TOKEN_SECRET=${randomBytes(32).toString('hex')}`;
writeFileSync(file, [
  '# written by scripts/dev/local-env.mjs for the LOCAL Supabase stack (git-ignored). Do not put remote keys here.',
  `NEXT_PUBLIC_SUPABASE_URL=${url}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${get('ANON_KEY')}`,
  `SUPABASE_SERVICE_ROLE_KEY=${get('SERVICE_ROLE_KEY')}`,
  `NEXT_PUBLIC_SITE_URL=${site}`,
  secretLine,
  ...keep.filter((l) => !l.startsWith('# written by') && !l.startsWith('PREVIEW_TOKEN_SECRET=')),
  '',
].join('\n'));
console.log(`local-env: wrote apps/web/.env.local (URL ${url}, keys hidden)`);
