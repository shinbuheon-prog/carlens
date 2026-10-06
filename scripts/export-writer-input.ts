// D-118 offline Writer, step 1 of 3: export the Writer input of one page (approved claims, consensus, KR trims, trim
// deltas — the same data the API Writer gets) to dist/offline/writer/<slug>.input.json (git-ignored, read-only on the DB).
// Step 2: a Claude Code session writes <slug>.json { page_type, generations, writer_output } following prompts/writer.md.
// Step 3: pnpm import:writer <file | folder> [--allow-remote] replays it through createDraft (all checks unchanged).
//
// Usage: pnpm export:writer <VEHICLE_HUB|GLOBAL_REVIEWS|COMPARE> <generation_slug> [second slug for COMPARE] [--out dir] [--allow-remote]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { exportWriterInput } from '../apps/web/src/lib/agents/offline-writer';

const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1]! : d; };
const pos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const [pageType, ...gens] = pos;
const OUT = opt('--out', 'dist/offline/writer');
function die(m: string): never { console.error(`export-writer: ${m}`); process.exit(2); }
if (!pageType || !['VEHICLE_HUB', 'GLOBAL_REVIEWS', 'COMPARE'].includes(pageType) || !gens.length) die('usage: pnpm export:writer <VEHICLE_HUB|GLOBAL_REVIEWS|COMPARE> <generation_slug> [second] [--allow-remote]');
let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!!url !== !!key) die('set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither for the local stack');
if (!url) {
  const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\n]+)"?$`, 'm')) ?? [])[1] ?? '';
  url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
}
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) die(`refusing to read ${host} without --allow-remote`);
console.log(`export source: ${host}`);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const r = await exportWriterInput(db, { page_type: pageType as 'VEHICLE_HUB', generations: gens });
// exitCode, not process.exit: exiting with the HTTP client's handles open aborts Node on Windows (libuv assertion)
if (!r.ok) { console.error(`export-writer: ${r.message}`); process.exitCode = 2; }
else {
  mkdirSync(OUT, { recursive: true });
  const slug = r.value.canonical_path.replace(/^\//, '').replace(/\//g, '_');
  const file = path.join(OUT, `${slug}.input.json`);
  writeFileSync(file, JSON.stringify({ ...r.value, rules: 'prompts/writer.md', output: `${slug}.json — { "page_type": "${r.value.page_type}", "generations": ${JSON.stringify(r.value.generations)}, "writer_output": { "sections": [...] } }` }, null, 2));
  console.log(`${r.value.canonical_path}: ${r.value.input.claims.length} approved claims, ${r.value.input.consensus.length} consensus rows -> ${file}`);
}
