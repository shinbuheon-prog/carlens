// Release test 9 (CLAUDE.md rule 5): the client bundle must not contain the service-role key or its variable name.
// Usage: pnpm --filter web build && pnpm check:bundle     (reads the key from the env or apps/web/.env.local)
// Scans apps/web/.next/static (everything shipped to browsers). Exit 1 on any hit; the key itself is never printed.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const staticDir = path.join(root, 'apps', 'web', '.next', 'static');
if (!existsSync(staticDir)) { console.error('check-bundle: apps/web/.next/static not found — run `pnpm --filter web build` first'); process.exit(1); }

let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const envFile = path.join(root, 'apps', 'web', '.env.local');
if (!key && existsSync(envFile)) key = (readFileSync(envFile, 'utf8').match(/^SUPABASE_SERVICE_ROLE_KEY=(.+)$/m)?.[1] ?? '').trim().replace(/^"|"$/g, '');
const needles: { label: string; value: string }[] = [{ label: 'variable name SUPABASE_SERVICE_ROLE_KEY', value: 'SUPABASE_SERVICE_ROLE_KEY' }];
if (key.length >= 20) needles.push({ label: 'service-role key value', value: key }, { label: 'service-role key (JWT signature part)', value: key.split('.').pop()! });
else console.warn('check-bundle: no service-role key in env/.env.local — only the variable name is checked');

function* files(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) { const p = path.join(dir, n); if (statSync(p).isDirectory()) yield* files(p); else yield p; }
}
let scanned = 0;
const hits: string[] = [];
for (const f of files(staticDir)) {
  if (!/\.(js|mjs|css|html|json|map|txt)$/.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  scanned++;
  for (const n of needles) if (text.includes(n.value)) hits.push(`${path.relative(root, f)}: ${n.label}`);
}
for (const h of hits) console.log(`LEAK\t${h}`);
console.log(`check-bundle: ${scanned} files scanned, ${needles.length} patterns, ${hits.length} hits`);
process.exitCode = hits.length ? 1 : 0;
