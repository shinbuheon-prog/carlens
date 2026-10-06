// D-118 offline Writer, step 3 of 3: replay session-written drafts through createDraft (input rebuilt from the DB,
// WriterOutput schema, citation and kr_delta checks, transitions, workflow_runs with model 'offline-session', cost 0).
// Usage: pnpm import:writer <file.json | folder> [more ...] [--allow-remote]   (a folder takes every *.json except *.input.json)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { importOfflineDraft, type OfflineDraftFile } from '../apps/web/src/lib/agents/offline-writer';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--')).flatMap((a) =>
  statSync(a, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(a).filter((f) => f.endsWith('.json') && !f.endsWith('.input.json')).sort().map((f) => path.join(a, f)) : [a]);
if (!files.length) { console.error('usage: pnpm import:writer <file.json | folder> [--allow-remote]'); process.exit(1); }
let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!!url !== !!key) { console.error('set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither for the local stack'); process.exit(1); }
if (!url) {
  const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\n]+)"?$`, 'm')) ?? [])[1] ?? '';
  url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
}
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) { console.error(`refusing to write ${host} without --allow-remote`); process.exit(1); }
console.log(`import target: ${host}`);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
for (const f of files) {
  const r = await importOfflineDraft(db, JSON.parse(readFileSync(f, 'utf8')) as OfflineDraftFile);
  if (r.ok) console.log(`ok ${f}: ${r.canonical_path} DRAFT v${r.version}`);
  else {
    failed++;
    console.error(`x ${f}: ${r.code} ${r.message}`);
    const issues = (r as { details?: unknown }).details;
    if (Array.isArray(issues)) for (const i of issues.slice(0, 10)) console.error(`    - ${JSON.stringify(i)}`);
  }
}
process.exitCode = failed ? 1 : 0;
