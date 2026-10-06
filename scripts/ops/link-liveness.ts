// 00 D-112 SOURCE_LINK_LIVENESS (backlog F8): weekly liveness check of the public source URLs — official price page,
// official specs page, photo source page and photo license page — exactly as the public views show them.
// HEAD first, one GET if HEAD does not answer 2xx/3xx. Outcome per URL:
//   OK          2xx / 3xx
//   FAILED      404 / 410, host not found, connection refused — the page is gone; pages show "출처 확인 중"
//   UNVERIFIED  401 / 403 / 429, 5xx, timeouts, other errors — the site refused or did not answer an automated
//               check (bot protection is common on OEM sites); listed here for a person, no badge on the page
// G2-1: ETag / Last-Modified / Content-Length are stored too; official price pages whose ETag or Last-Modified changed
// since the previous OK check are listed as CHANGED for a person to re-read (exit code unchanged: a change is not a
// failure). Hosts that rebuild the page on every request (DYNAMIC_HOSTS) are counted as not watchable instead.
// Results go to source_link_checks (one row per URL per run); pages read v_source_link_status. This script is the
// only place that makes these outbound requests; pages never do. It does not imitate a browser or retry around a
// refusal (CLAUDE.md rule 12).
//
// Usage: pnpm ops:links [--dry-run] [--allow-remote] [--from-seed]
//   Local stack by default (keys from `supabase status -o env`). A non-local URL needs NEXT_PUBLIC_SUPABASE_URL +
//   SUPABASE_SERVICE_ROLE_KEY and --allow-remote. --dry-run checks and prints, writes nothing.
//   --from-seed reads the URLs from supabase/seed CSVs instead of a DB (a superset of the public URLs: unchecked photo
//   candidates and unlisted models included); needs no key and writes nothing.
//   Exit 0 when nothing FAILED, 1 when any URL FAILED (the run is still recorded), 2 on setup errors.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { parseCsv } from '../../packages/schemas/src/csv.ts';

type Kind = 'PRICE' | 'SPECS' | 'PHOTO_SOURCE' | 'PHOTO_LICENSE' | 'REVIEW_SOURCE';
type Outcome = 'OK' | 'FAILED' | 'UNVERIFIED';
type Sig = { etag: string | null; last_modified: string | null; content_length: number | null };
type Result = { url: string; kinds: Kind[]; outcome: Outcome; method: 'HEAD' | 'GET'; http_status: number | null; error: string | null } & Sig;
const KINDS: Kind[] = ['PRICE', 'SPECS', 'PHOTO_SOURCE', 'PHOTO_LICENSE', 'REVIEW_SOURCE'];

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const FROM_SEED = args.includes('--from-seed');
const TIMEOUT_MS = 20_000;
const CONCURRENCY = 6;
const UA = 'carlens-link-check/1.0 (+https://carlens-pi.vercel.app/partners)';
const GONE_STATUS = new Set([404, 410]);
// official pages rebuilt on every request (no stable ETag / Last-Modified): change detection cannot use them
const DYNAMIC_HOSTS = new Set(['configure.bmw.co.kr', 'www.porsche.com']);
const GONE_ERRORS = new Set(['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN_PERMANENT']);

function die(msg: string): never { console.error(`link-liveness: ${msg}`); process.exit(2); }

function connect(): SupabaseClient {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!!url !== !!key) die(`set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (only ${url ? 'the URL' : 'the key'} is set)`);
  if (!url) {
    try {
      const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
      const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
      url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
    } catch { die('no DB: start the local stack (pnpm db:start), set the remote URL and key, or use --from-seed'); }
  }
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) die(`refusing to write to ${host} without --allow-remote`);
  console.log(`target: ${host}${DRY ? ' (dry run)' : ''}`);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function bag() {
  const urls = new Map<string, Set<Kind>>();
  const add = (u: unknown, k: Kind) => {
    if (typeof u !== 'string' || !u.startsWith('https://')) return;
    if (!urls.has(u)) urls.set(u, new Set());
    urls.get(u)!.add(k);
  };
  return { urls, add };
}

// the URLs a visitor can click today, from the public views only
async function collect(db: SupabaseClient) {
  const { urls, add } = bag();
  const hubs = await db.from('v_browse_hub').select('kr_trims');
  if (hubs.error) die(`v_browse_hub: ${hubs.error.message}`);
  for (const h of hubs.data ?? []) for (const t of (h.kr_trims ?? []) as { official_source_url?: string; specs_source_url?: string }[]) {
    add(t.official_source_url, 'PRICE');
    add(t.specs_source_url, 'SPECS');
  }
  const imgs = await db.from('v_vehicle_images').select('source_page_url,license_url');
  if (imgs.error) die(`v_vehicle_images: ${imgs.error.message}`);
  for (const i of imgs.data ?? []) { add(i.source_page_url, 'PHOTO_SOURCE'); add(i.license_url, 'PHOTO_LICENSE'); }
  // D-117 (G1-5a): review sources whose rights a person confirmed; v_public_sources shows them only after this check
  const revs = await db.from('sources').select('canonical_url').neq('source_type', 'OFFICIAL').in('rights_status', ['LINK_ONLY', 'LICENSED']).not('status', 'in', '(NEW,ARCHIVED)');
  if (revs.error) die(`sources: ${revs.error.message}`);
  for (const r of revs.data ?? []) add(r.canonical_url, 'REVIEW_SOURCE');
  return urls;
}

function collectSeed() {
  const { urls, add } = bag();
  const read = (f: string) => (existsSync(f) ? parseCsv(readFileSync(f, 'utf8')) : []);
  for (const r of read('supabase/seed/trims_kr.csv')) add(r.official_source_url, 'PRICE');
  for (const r of read('supabase/seed/trim_specs_kr.csv')) add(r.source_url, 'SPECS');
  for (const r of read('supabase/seed/vehicle_images.csv')) { add(r.source_page_url, 'PHOTO_SOURCE'); add(r.license_url, 'PHOTO_LICENSE'); }
  return urls;
}

const NO_SIG: Sig = { etag: null, last_modified: null, content_length: null };
async function hit(url: string, method: 'HEAD' | 'GET'): Promise<{ status: number | null; error: string | null } & Sig> {
  try {
    const r = await fetch(url, { method, redirect: 'follow', headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    await r.body?.cancel().catch(() => {});
    const len = r.headers.get('content-length');
    return { status: r.status, error: null, etag: r.headers.get('etag'), last_modified: r.headers.get('last-modified'), content_length: len && /^\d+$/.test(len) ? Number(len) : null };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    return { status: null, error: (err.cause?.code ?? err.name ?? 'ERROR').slice(0, 120), ...NO_SIG };
  }
}

export function classify(status: number | null, error: string | null): Outcome {
  if (status !== null && status >= 200 && status < 400) return 'OK';
  if ((status !== null && GONE_STATUS.has(status)) || (error !== null && GONE_ERRORS.has(error))) return 'FAILED';
  return 'UNVERIFIED';
}

async function check(url: string, kinds: Kind[]): Promise<Result> {
  const head = await hit(url, 'HEAD');
  const sig = (h: Sig): Sig => ({ etag: h.etag, last_modified: h.last_modified, content_length: h.content_length });
  if (classify(head.status, head.error) === 'OK') return { url, kinds, outcome: 'OK', method: 'HEAD', http_status: head.status, error: null, ...sig(head) };
  const get = await hit(url, 'GET'); // some servers refuse HEAD (403/405) or answer it differently
  return { url, kinds, outcome: classify(get.status, get.error), method: 'GET', http_status: get.status, error: get.error, ...sig(get) };
}

async function main() {
  const db = FROM_SEED ? null : connect();
  if (FROM_SEED) console.log('source: supabase/seed CSVs (superset of the public URLs; nothing is written)');
  const urls = db ? await collect(db) : collectSeed();
  const list = [...urls.entries()].map(([u, k]) => ({ url: u, kinds: [...k].sort() })).sort((a, b) => a.url.localeCompare(b.url));
  console.log(`checking ${list.length} URLs (HEAD, then GET once)`);
  const results: Result[] = [];
  for (let i = 0; i < list.length; i += CONCURRENCY) {
    results.push(...await Promise.all(list.slice(i, i + CONCURRENCY).map((x) => check(x.url, x.kinds))));
  }
  // G2-1: official price pages whose change signal differs from the previous OK check. A person opens the page
  // and, if the price changed, adds a row with a new valid_from (the DB keeps the old one and closes it).
  const changed: string[] = [];
  const unwatchable: string[] = [];
  if (db) {
    // only PRICE pages, compared on ETag / Last-Modified (Content-Length moves with any dynamic markup). Pages built anew on
    // every request give no usable signal (first remote run 2026-10-06: 38 BMW configurator + 4 Porsche model pages
    // "changed" within a day) — they are listed as not watchable instead of flooding the re-read list.
    const watch = results.filter((r) => r.outcome === 'OK' && r.kinds.includes('PRICE') && !DYNAMIC_HOSTS.has(new URL(r.url).hostname));
    unwatchable.push(...results.filter((r) => r.outcome === 'OK' && r.kinds.includes('PRICE') && DYNAMIC_HOSTS.has(new URL(r.url).hostname)).map((r) => r.url));
    for (let i = 0; i < watch.length; i += 50) {
      const urls = watch.slice(i, i + 50).map((r) => r.url);
      const { data, error } = await db.from('source_link_checks').select('url,etag,last_modified,content_length,checked_at').in('url', urls).eq('outcome', 'OK').order('checked_at', { ascending: false });
      if (error) die(`source_link_checks: ${error.message}`);
      const prev = new Map<string, Sig>();
      for (const p of (data ?? []) as (Sig & { url: string })[]) if (!prev.has(p.url)) prev.set(p.url, p);
      for (const r of watch.slice(i, i + 50)) {
        const p = prev.get(r.url);
        if (!p) continue;
        const diff = (a: unknown, b: unknown) => a != null && b != null && a !== b;
        if (diff(p.etag, r.etag) || diff(p.last_modified, r.last_modified)) changed.push(r.url);
      }
    }
  }
  if (db && !DRY && results.length) {
    const run_id = randomUUID();
    const { error } = await db.from('source_link_checks').insert(results.map((r) => ({ run_id, ...r })));
    if (error) die(`source_link_checks: ${error.message}`);
    console.log(`recorded run ${run_id}`);
  }
  const count = (o: Outcome) => results.filter((r) => r.outcome === o);
  const byKind = (o: Outcome) => JSON.stringify(Object.fromEntries(KINDS.map((k) => [k, count(o).filter((r) => r.kinds.includes(k)).length])));
  console.log(`OK ${count('OK').length} · FAILED ${count('FAILED').length} · UNVERIFIED ${count('UNVERIFIED').length}`);
  for (const o of ['OK', 'FAILED', 'UNVERIFIED'] as Outcome[]) console.log(`  ${o.padEnd(10)} by kind ${byKind(o)}`);
  for (const o of ['FAILED', 'UNVERIFIED'] as Outcome[]) for (const r of count(o)) console.log(`  ${o} ${r.http_status ?? r.error} [${r.kinds.join(',')}] ${r.url}`);
  console.log(`CHANGED since the previous check (official price pages to re-read): ${changed.length}`);
  if (unwatchable.length) console.log(`  (not watchable, page is rebuilt on every request — re-read by hand when the brand announces new prices: ${unwatchable.length})`);
  for (const u of changed) console.log(`  CHANGED ${u}`);
  process.exit(count('FAILED').length ? 1 : 0);
}

main().catch((e) => die(String((e as Error)?.message ?? e)));
