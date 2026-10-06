// D-100 offline extraction, step 1 of 3 (track G · G0-3): export what a Claude Code session needs to read, per ingested
// review source of a generation — source facts, the stored paragraphs (or timed viewing notes) and the generation's KR
// trims — into dist/offline/<generation>/<source_id>.input.json (git-ignored). Step 2: the session writes
// <source_id>.json next to it ({ source_id, entity, extraction }). Step 3: pnpm import:offline <files> [--allow-remote].
// Read-only: nothing is written to the DB. The exported text is the private ingest copy (05 §1: retention 90 days) —
// keep it on this machine and delete the folder after the import.
//
// Usage: pnpm export:offline <generation_slug> [more ...] [--out dist/offline] [--allow-remote]
//   Local stack by default (like scripts/seed.ts). A non-local URL needs NEXT_PUBLIC_SUPABASE_URL +
//   SUPABASE_SERVICE_ROLE_KEY and --allow-remote. Only sources in status INGESTED with usable rights are exported.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { INGEST } from '../config/ingest.ts';

const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1]! : d; };
const OUT = opt('--out', 'dist/offline');
const gens = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
function die(msg: string): never { console.error(`export-offline: ${msg}`); process.exit(2); }
if (!gens.length) die('usage: pnpm export:offline <generation_slug> [more ...] [--out dir] [--allow-remote]');

let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!!url !== !!key) die('set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither for the local stack');
if (!url) {
  try {
    const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
    url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
  } catch { die('no DB: start the local stack (pnpm db:start) or set the remote URL and key'); }
}
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) die(`refusing to read ${host} without --allow-remote`);
console.log(`export source: ${host}`);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const USABLE = ['LINK_ONLY', 'LICENSED', 'OWN'];

let total = 0;
for (const slug of gens) {
  const { data: g } = await db.from('generations').select('id,slug,code,vehicles(model_name,model_name_ko,brands(name))').eq('slug', slug).maybeSingle();
  if (!g) die(`unknown generation ${slug}`);
  const { data: trims } = await db.from('trims').select('name,market_code,drivetrain,powertrain').eq('generation_id', g.id).eq('active', true).order('market_code').order('name');
  const { data: srcs, error } = await db.from('sources')
    .select('id,status,rights_status,source_type,ingestion_method,canonical_url,publisher,country_code,language,title,published_at,raw_ref')
    .eq('metadata->>generation_slug', slug).eq('status', 'INGESTED').neq('source_type', 'OFFICIAL');
  if (error) die(error.message);
  const dir = path.join(OUT, slug);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const s of srcs ?? []) {
    if (!USABLE.includes(s.rights_status as string)) { console.log(`  skip ${s.id}: rights ${s.rights_status}`); continue; }
    const raw = await db.storage.from(INGEST.RAW_BUCKET).download(String(s.raw_ref).replace(`${INGEST.RAW_BUCKET}/`, ''));
    if (raw.error || !raw.data) { console.log(`  skip ${s.id}: raw text missing`); continue; }
    const doc = JSON.parse(await raw.data.text()) as { method: string; paragraphs: { n: number; text: string; t?: number | null }[] };
    const v = g.vehicles as unknown as { model_name: string; model_name_ko: string | null; brands: { name: string } | null } | null;
    writeFileSync(path.join(dir, `${s.id}.input.json`), JSON.stringify({
      source: { id: s.id, type: s.source_type, method: doc.method, url: s.canonical_url, publisher: s.publisher, country_code: s.country_code, language: s.language, title: s.title, published_at: s.published_at, rights_status: s.rights_status },
      generation: { slug: g.slug, code: g.code, brand: v?.brands?.name ?? null, model: v?.model_name ?? null, model_ko: v?.model_name_ko ?? null },
      trims: trims ?? [],
      paragraphs: doc.paragraphs,
      output: `${s.id}.json — { "source_id": "${s.id}", "entity": EntityParserOutput, "extraction": ExtractorOutput } (prompts/entity_parser.md, prompts/extractor.md)`,
    }, null, 2));
    n++;
  }
  console.log(`${slug}: ${n} source(s) -> ${dir}`);
  total += n;
}
console.log(`exported ${total} source(s). Delete ${OUT} after the import (private ingest copies).`);
