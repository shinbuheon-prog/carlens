// D-100: import offline (Claude Code session) extractions for human review.
// Usage: pnpm import:offline <file.json | folder> [more ...] [--allow-remote]
//   A folder imports every *.json in it except the exported *.input.json files (one path argument, no shell globbing).
//   Each file: { "source_id": "<uuid>", "entity": EntityParserOutput, "extraction": ExtractorOutput, "session_note"?: "..." }
//   Local stack by default, like scripts/seed.ts. Nothing is approved here.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { importOfflineExtraction, type OfflineFile } from '../apps/web/src/lib/agents/offline';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--')).flatMap((a) =>
  statSync(a, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(a).filter((f) => f.endsWith('.json') && !f.endsWith('.input.json')).sort().map((f) => path.join(a, f)) : [a]);
if (!files.length) { console.error('usage: pnpm import:offline <file.json | folder> [--allow-remote]'); process.exit(1); }
let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!!url !== !!key) { console.error('set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither for the local stack'); process.exit(1); }
if (!url) {
  const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
  url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
}
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) { console.error(`refusing to write ${host} without --allow-remote`); process.exit(1); }
console.log(`import target: ${host}`);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
for (const f of files) {
  const r = await importOfflineExtraction(db, JSON.parse(readFileSync(f, 'utf8')) as OfflineFile);
  if (!r.ok) { failed++; console.error(`x ${f}: ${r.reason}`); continue; }
  const o = r.outcome;
  console.log(`ok ${f}: ${o.ok ? o.status : `${o.code} ${o.message}`} · kept ${r.kept} · dropped ${r.dropped.length}`);
  for (const d of r.dropped) console.log(`    - claim ${d.index}: ${d.reason}`);
  if (!o.ok) failed++;
}
process.exitCode = failed ? 1 : 0;
