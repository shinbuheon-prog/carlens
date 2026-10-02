// T6.3: recompute consensus snapshots from review_dimension_votes (no LLM).
// Usage: pnpm recompute [--generation g60] [--allow-remote]
//   Without --generation every generation with votes is recomputed. Local stack by default, like scripts/seed.ts.
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { recomputeGeneration } from '../packages/consensus/src/recompute.ts';

class CliError extends Error {}
process.on('uncaughtException', (e) => { console.error(e instanceof CliError ? `recompute: ${e.message}` : e); process.exitCode = 1; });
const args = process.argv.slice(2);
const arg = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);

let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!url || !key) {
  const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
  url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
}
if (!url || !key) throw new CliError('no DB (pnpm db:start, or set NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)');
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) throw new CliError(`refusing to write ${host} without --allow-remote`);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const slug = arg('--generation');
const { data: gens, error } = slug
  ? await db.from('generations').select('id,slug').eq('slug', slug)
  : await db.from('generations').select('id,slug').order('slug');
if (error) throw new CliError(error.message);
if (!gens?.length) throw new CliError(`no generation ${slug ?? ''}`.trim());
const asOf = new Date().toISOString();
for (const g of gens) {
  const r = await recomputeGeneration(db, g.id as string, asOf);
  if (!r.ok) { console.error(`  ${g.slug}: ${r.message}`); process.exitCode = 1; continue; }
  const dims = new Set(r.rows.map((x) => x.dimension)).size;
  console.log(`recompute: ${g.slug} · ${dims} dimensions · ${r.stored} rows · as_of ${asOf}`);
}
