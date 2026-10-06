// T3.3 seed: supabase/seed/*.csv -> brands, segments, vehicles, generations, trims (KR + review markets),
// trim_price_history, OFFICIAL sources (D-14) and the editor's source list (sources.csv, status NEW).
// state_transitions / app_config / markets are NOT written: they must equal migration 0007 (C-15, SEED_SCOPE);
// any difference stops the run. Comment lines (#) are ignored. Empty price -> trim only + warning (D-33).
// Usage: pnpm seed [--dir supabase/seed] [--allow-remote]
//   Local stack by default (keys from `supabase status -o env`). A non-local URL needs --allow-remote,
//   and the operational DB is never written by an agent (ticket 10).
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { parseCsv } from '../packages/schemas/src/csv.ts';
import { urlHash, normalizeUrl } from '../packages/schemas/src/url.ts';
import { URL_HASH } from '../config/ingest.ts';

const TRACKING = { prefixes: URL_HASH.TRACKING_PARAM_PREFIXES, names: URL_HASH.TRACKING_PARAMS };
const args = process.argv.slice(2);
const dirArg = args.indexOf('--dir');
const DIR = path.resolve(dirArg >= 0 && args[dirArg + 1] ? args[dirArg + 1]! : 'supabase/seed');
const warnings: string[] = [];

// fail() throws instead of process.exit(): exiting with open fetch handles crashes Node on Windows (0xC0000409)
class SeedError extends Error {}
let runId: string | null = null; // seed_runs row (0024): the run is recorded so a failed or partial seed is visible
process.on('uncaughtException', (e) => {
  console.error(e instanceof SeedError ? `seed: ${e.message}` : e);
  process.exitCode = 1;
  if (runId) void db.from('seed_runs').update({ status: 'FAILED', finished_at: new Date().toISOString(), error: String((e as Error).message ?? e).slice(0, 1000) }).eq('id', runId);
});
function fail(msg: string): never { throw new SeedError(msg); }
function csv(name: string): Record<string, string>[] {
  const f = path.join(DIR, name);
  return existsSync(f) ? parseCsv(readFileSync(f, 'utf8')) : [];
}
let targetHost = '';
function connect(): SupabaseClient {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  // a key without a URL (or the reverse) means the person meant a specific DB; never fall back to another one silently
  if (!!url !== !!key) fail(`set both NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (only ${url ? 'the URL' : 'the key'} is set); for the local stack set neither`);
  if (!url || !key) {
    try {
      const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
      const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
      url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
    } catch { fail('no DB: set NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY or start the local stack (pnpm db:start)'); }
  }
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) fail(`refusing to seed ${host} without --allow-remote`);
  console.log(`seed target: ${host}`);
  targetHost = host;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) fail(`${what}: ${error.message}`);
  return data;
}

const db = connect();
const PRUNE = args.includes('--prune');
{
  const { data: run } = await db.from('seed_runs').insert({ target_host: targetHost }).select('id').single();
  runId = (run?.id as string | undefined) ?? null; // before 0024 the table does not exist: seeding still works
}

// 1. parity with 0007 (canonical)
const key = (r: Record<string, string>, cols: string[]) => cols.map((c) => String(r[c] ?? '').trim()).join('|');
async function parity(table: string, file: string, cols: string[]) {
  const rows = (await must(db.from(table).select(cols.join(',')), table)) as unknown as Record<string, string>[];
  const inDb = new Set(rows.map((r) => key(r, cols)));
  const inCsv = new Set(csv(file).map((r) => key(r, cols)));
  const missing = [...inCsv].filter((k) => !inDb.has(k));
  const extra = [...inDb].filter((k) => !inCsv.has(k));
  if (missing.length || extra.length) fail(`${file} differs from migration 0007 (${table}): only in CSV ${JSON.stringify(missing)} · only in DB ${JSON.stringify(extra)}`);
}
await parity('markets', 'markets.csv', ['code', 'name_ko', 'locale', 'currency_code']);
await parity('app_config', 'app_config.csv', ['key', 'value']);
await parity('state_transitions', 'state_transitions.csv', ['entity_type', 'from_state', 'to_state', 'allowed_actor']);

// 2. master data
const brands = csv('brands.csv');
// D-92: test_drive_url is the brand's own KR test-drive page, opened by a person (test_drive_checked_at); https only
for (const b of brands) {
  if (b.test_drive_url && (!/^https:\/\//.test(b.test_drive_url) || !b.test_drive_checked_at)) fail(`brands.csv ${b.slug}: test_drive_url must be https and have test_drive_checked_at (00 D-92)`);
}
await must(db.from('brands').upsert(brands.map((b) => ({ slug: b.slug, name: b.name, name_ko: b.name_ko || null, country_code: b.country_code || null,
  ...('test_drive_url' in b ? { test_drive_url: b.test_drive_url || null, test_drive_checked_at: b.test_drive_checked_at || null } : {}) })), { onConflict: 'slug' }), 'brands');
const segments = csv('segments.csv');
await must(db.from('segments').upsert(segments.map((s) => ({ code: s.code, name_ko: s.name_ko, body_type: s.body_type || null, default_weights: s.default_weights ? JSON.parse(s.default_weights) : null })), { onConflict: 'code' }), 'segments');
const brandId = new Map(((await must(db.from('brands').select('id,slug'), 'brands')) as { id: string; slug: string }[]).map((b) => [b.slug, b.id]));
const segId = new Map(((await must(db.from('segments').select('id,code'), 'segments')) as { id: string; code: string }[]).map((s) => [s.code, s.id]));
const vehicles = csv('vehicles.csv');
for (const v of vehicles) if (!brandId.has(v.brand_slug!) || !segId.has(v.segment_code!)) fail(`vehicles.csv: unknown brand ${v.brand_slug} or segment ${v.segment_code}`);
for (const v of vehicles) if (v.tier && !['TIER_A', 'TIER_B'].includes(v.tier)) fail(`vehicles.csv ${v.slug}: tier must be TIER_A or TIER_B (00 D-81)`);
await must(db.from('vehicles').upsert(vehicles.map((v) => ({ brand_id: brandId.get(v.brand_slug!), segment_id: segId.get(v.segment_code!), model_name: v.model_name, model_name_ko: v.model_name_ko || null, slug: v.slug, ...(v.tier ? { tier: v.tier } : {}) })), { onConflict: 'brand_id,slug' }), 'vehicles');
const vehRows = (await must(db.from('vehicles').select('id,slug'), 'vehicles')) as { id: string; slug: string }[];
const vehId = new Map(vehRows.map((v) => [v.slug, v.id]));
const generations = csv('generations.csv');
for (const g of generations) if (!vehId.has(g.vehicle_slug!)) fail(`generations.csv: unknown vehicle ${g.vehicle_slug}`);
const num = (s: string | undefined) => (s ? Number(s) : null);
await must(db.from('generations').upsert(generations.map((g) => ({ vehicle_id: vehId.get(g.vehicle_slug!), code: g.code, slug: g.slug, start_year: num(g.start_year), end_year: num(g.end_year), global_launch_date: g.global_launch_date || null, kr_launch_date: g.kr_launch_date || null })), { onConflict: 'slug' }), 'generations');
const genId = new Map(((await must(db.from('generations').select('id,slug'), 'generations')) as { id: string; slug: string }[]).map((g) => [g.slug, g.id]));

// 3. OFFICIAL sources from trims_kr.official_source_url (D-14) + the editor's sources.csv (NEW)
async function ensureSource(row: Record<string, unknown>): Promise<string> {
  const hash = urlHash(String(row.canonical_url), TRACKING);
  const found = (await must(db.from('sources').select('id').eq('url_hash', hash).maybeSingle(), 'sources')) as { id: string } | null;
  if (found) return found.id;
  const ins = (await must(db.from('sources').insert({ ...row, canonical_url: normalizeUrl(String(row.canonical_url), TRACKING), url_hash: hash }).select('id').single(), 'sources insert')) as { id: string };
  return ins.id;
}
const trimsKr = csv('trims_kr.csv');
const officialId = new Map<string, string>();
for (const t of trimsKr) {
  if (!t.official_source_url) { warnings.push(`trims_kr ${t.generation_slug} ${t.trim_name}: official_source_url 없음`); continue; }
  if (!officialId.has(t.official_source_url)) {
    officialId.set(t.official_source_url, await ensureSource({ canonical_url: t.official_source_url, source_type: 'OFFICIAL', ingestion_method: 'MANUAL_NOTE', rights_status: 'LINK_ONLY', country_code: 'KR', language: 'ko' }));
  }
}
let editorSources = 0;
for (const s of csv('sources.csv')) {
  // optional generation_slug: stored like the Source Inbox does (metadata), so ingest creates the review on that generation
  if (s.generation_slug && !genId.has(s.generation_slug)) fail(`sources.csv ${s.canonical_url}: unknown generation_slug ${s.generation_slug}`);
  const metadata = { ...(s.reviewer_name ? { reviewer_name: s.reviewer_name } : {}), ...(s.generation_slug ? { generation_slug: s.generation_slug } : {}) };
  await ensureSource({
    canonical_url: s.canonical_url, source_type: s.source_type, publisher: s.publisher || null, country_code: s.country_code || null,
    language: s.language || null, title: s.title || null, published_at: s.published_at || null, ingestion_method: s.ingestion_method,
    rights_status: s.rights_status || 'UNKNOWN', metadata: Object.keys(metadata).length ? metadata : null,
  });
  editorSources++;
}

// 3b. Phase 2 (00 D-83·D-84): photo candidates and next-car edges. Photos always go in unchecked (human_checked is set
//     by a signed-in editor in /admin/catalog); the same rules as packages/schemas catalog.ts are checked here.
const LICENSES = ['CC0', 'PD', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY-SA 3.0 de', 'UNSPLASH', 'PEXELS', 'OEM_MEDIA'];
let photos = 0;
for (const i of csv('vehicle_images.csv')) {
  const gid = genId.get(i.generation_slug!);
  if (!gid) fail(`vehicle_images.csv: unknown generation_slug ${i.generation_slug}`);
  if (!LICENSES.includes(i.license!)) fail(`vehicle_images.csv ${i.source_page_url}: license must be one of ${LICENSES.join(', ')} (00 D-83)`);
  if (!i.source_page_url?.startsWith('https://')) fail(`vehicle_images.csv: source_page_url must be https`);
  // D-83 (2026-10-04): CC/PD from Commons or Flickr; Unsplash / Pexels under their own licenses (free photos only)
  const site = i.license === 'UNSPLASH' ? /^https:\/\/unsplash\.com\/photos\// : i.license === 'PEXELS' ? /^https:\/\/www\.pexels\.com\/photo\// : /^https:\/\/(commons\.wikimedia\.org|www\.flickr\.com)\//;
  if (i.license !== 'OEM_MEDIA' && !site.test(i.source_page_url)) fail(`vehicle_images.csv ${i.source_page_url}: ${i.license} photos come from ${site.source} (00 D-83)`);
  if (i.image_url && /plus\.unsplash\.com|istockphoto|gettyimages/.test(i.image_url)) fail(`vehicle_images.csv ${i.source_page_url}: paid/stock images are not allowed (00 D-83)`);
  if (!i.image_url && !i.storage_path) fail(`vehicle_images.csv ${i.source_page_url}: image_url or storage_path`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.retrieved_at ?? '')) fail(`vehicle_images.csv ${i.source_page_url}: retrieved_at YYYY-MM-DD`);
  const found = await must(db.from('vehicle_images').select('id').eq('generation_id', gid!).eq('source_page_url', i.source_page_url).maybeSingle(), 'images');
  if (found) continue;
  await must(db.from('vehicle_images').insert({ generation_id: gid, image_url: i.image_url || null, storage_path: i.storage_path || null, source_page_url: i.source_page_url, license: i.license, license_url: i.license_url || null, author: i.author || null, changes: i.changes || null, alt_ko: i.alt_ko || null, sort_order: i.sort_order ? Number(i.sort_order) : 100, retrieved_at: i.retrieved_at }), 'image insert');
  photos++;
}
// 3c. D-97 offline plate marking (2026-10-05, owner: no API spend): Claude Code looked at each photo in a session and
//     wrote the plate boxes (padded) to photo_plate_regions.csv; an empty list means "looked, no readable plate".
//     Applied only to photos without boxes (an editor's boxes win); a photo already copied is re-copied blurred
//     (storage_path cleared -> /admin/catalog "남은 사진 복사"). One SUCCEEDED PLATE_DETECT run is recorded per photo
//     so the fail-safe treats it as handled; cost 0, model 'claude-code-session'.
let plateMarked = 0, plateRecopy = 0;
const plateRows = csv('photo_plate_regions.csv');
// one read of photos and finished detections (274 rows -> two queries, not 548)
const imgByPage = new Map(((await must(db.from('vehicle_images').select('id,source_page_url,blur_regions,storage_path'), 'plate images')) as { id: string; source_page_url: string; blur_regions: unknown[] | null; storage_path: string | null }[]).map((i) => [i.source_page_url, i]));
const plateDone = new Set(((await must(db.from('workflow_runs').select('entity_id').eq('job_type', 'PLATE_DETECT').eq('status', 'SUCCEEDED'), 'plate runs')) as { entity_id: string }[]).map((x) => x.entity_id));
for (const r of plateRows) {
  let regions: { x: number; y: number; w: number; h: number }[];
  try { regions = JSON.parse(r.regions || '[]'); } catch { fail(`photo_plate_regions.csv ${r.source_page_url}: regions must be JSON`); }
  if (!Array.isArray(regions!) || regions!.length > 8 || !regions!.every((b) => [b.x, b.y, b.w, b.h].every((v) => typeof v === 'number' && v >= 0 && v <= 1) && b.w > 0.005 && b.h > 0.005 && b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001)) fail(`photo_plate_regions.csv ${r.source_page_url}: up to 8 boxes {x,y,w,h} inside 0..1`);
  const img = imgByPage.get(r.source_page_url!);
  if (!img) { warnings.push(`photo_plate_regions.csv: no photo row for ${r.source_page_url}`); continue; }
  if ((img.blur_regions ?? []).length || plateDone.has(img.id)) continue;
  if (regions!.length) {
    await must(db.from('vehicle_images').update({ blur_regions: regions!, ...(img.storage_path ? { storage_path: null } : {}) }).eq('id', img.id), 'plate regions');
    if (img.storage_path) plateRecopy++;
  }
  await must(db.from('workflow_runs').insert({ job_type: 'PLATE_DETECT', entity_type: 'vehicle_image', entity_id: img.id, actor_type: 'SERVICE_AGENT', model_provider: 'anthropic', model_id: 'claude-code-session', prompt_version: `plate_detector@offline-${r.checked_at ?? ''}`, cost_usd: 0, status: 'SUCCEEDED', ended_at: new Date().toISOString(), metrics: { offline: true, regions: regions!.length, method: r.method ?? null } }), 'plate run');
  plateMarked++;
}

// 3d. --prune (P3-1): photo candidates no longer in vehicle_images.csv are withdrawn (withdrawn_at, hidden from every
//     public view), never deleted; a row that comes back into the CSV is restored. SYNTHETIC test rows are left alone.
const pruned: string[] = [];
let restored = 0;
{
  const keep = new Set(csv('vehicle_images.csv').map((i) => i.source_page_url));
  const rows = (await must(db.from('vehicle_images').select('id,source_page_url,withdrawn_at'), 'images for prune')) as { id: string; source_page_url: string; withdrawn_at: string | null }[];
  for (const r of rows) {
    if (r.source_page_url.includes('SYNTHETIC') || new URL(r.source_page_url).hostname.endsWith('.invalid')) continue; // test rows (rule 7)
    if (keep.has(r.source_page_url) && r.withdrawn_at) { await must(db.from('vehicle_images').update({ withdrawn_at: null }).eq('id', r.id), 'restore'); restored++; }
    else if (!keep.has(r.source_page_url) && !r.withdrawn_at) {
      if (PRUNE) await must(db.from('vehicle_images').update({ withdrawn_at: new Date().toISOString() }).eq('id', r.id), 'withdraw');
      pruned.push(r.source_page_url);
    }
  }
  if (pruned.length && !PRUNE) warnings.push(`vehicle_images: ${pruned.length} rows are not in the CSV (run with --prune to withdraw them): ${pruned.slice(0, 3).join(', ')}${pruned.length > 3 ? ' …' : ''}`);
}

// 3e. D-104: dealer channels and ad slots (ads). Rows go in unlisted; a person lists them in /admin/partners.
//     Key: (brand, dealer_name, contract_start) / slot_key. Existing rows keep their listing; fields are refreshed.
let dealers = 0, slots = 0;
{
  const brandId = new Map(((await must(db.from('brands').select('id,slug'), 'brands')) as { id: string; slug: string }[]).map((b) => [b.slug, b.id]));
  const day = (v: string | undefined, what: string) => { if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(`${what}: date must be YYYY-MM-DD`); return v || null; };
  for (const d of csv('dealer_channels.csv')) {
    const b = brandId.get(d.brand ?? '');
    if (!b) fail(`dealer_channels.csv: unknown brand ${d.brand}`);
    if (!/^https:\/\//.test(d.channel_url ?? '') || /[?&]utm_/i.test(d.channel_url ?? '')) fail(`dealer_channels.csv ${d.dealer_name}: channel_url must be https without utm_ parameters`);
    const start = day(d.contract_start, 'dealer contract_start'), end = day(d.contract_end, 'dealer contract_end');
    if (!start || !end) fail(`dealer_channels.csv ${d.dealer_name}: contract_start and contract_end are required`);
    const found = await must(db.from('dealer_channels').select('id').eq('brand_id', b!).eq('dealer_name', d.dealer_name!).eq('contract_start', start!).maybeSingle(), 'dealer');
    const row = { brand_id: b!, dealer_name: d.dealer_name!, channel_url: d.channel_url!, contract_start: start!, contract_end: end! };
    if (found) await must(db.from('dealer_channels').update({ channel_url: row.channel_url, contract_end: row.contract_end, updated_at: new Date().toISOString() }).eq('id', found.id), 'dealer update');
    else await must(db.from('dealer_channels').insert(row), 'dealer insert');
    dealers++;
  }
  for (const a of csv('ad_slots.csv')) {
    if (!['hub_footer', 'brand_footer', 'partners'].includes(a.page_scope ?? '')) fail(`ad_slots.csv ${a.slot_key}: page_scope must be hub_footer, brand_footer or partners (D-98)`);
    const b = a.brand ? brandId.get(a.brand) : null;
    if (a.brand && !b) fail(`ad_slots.csv ${a.slot_key}: unknown brand ${a.brand}`);
    if ([a.creative_url, a.target_url].some((u) => !/^https:\/\//.test(u ?? '') || /[?&]utm_/i.test(u ?? ''))) fail(`ad_slots.csv ${a.slot_key}: creative_url and target_url must be https without utm_ parameters`);
    const row = { slot_key: a.slot_key!, page_scope: a.page_scope!, partner_name: a.partner_name!, creative_url: a.creative_url!, target_url: a.target_url!, alt_ko: a.alt_ko!, brand_id: b ?? null, starts_on: day(a.starts_on, 'slot starts_on'), ends_on: day(a.ends_on, 'slot ends_on') };
    await must(db.from('ad_slots').upsert(row, { onConflict: 'slot_key' }), 'slot upsert'); // listed_at / listed_by untouched
    slots++;
  }
}

// 3f. F10 / V2: vehicle videos (YouTube video or channel links per generation). Rows go in unchecked and unlisted;
//     an ADMIN opens the video and lists it in /admin/videos. Key: (generation, normalized URL — the DB function that
//     the insert trigger uses); title / channel / country are refreshed, the check and listing stay as they are.
let videos = 0;
for (const v of csv('vehicle_videos.csv')) {
  const gid = genId.get(v.generation_slug ?? '');
  if (!gid) fail(`vehicle_videos.csv: unknown generation ${v.generation_slug}`);
  if (!['KR', 'INT'].includes(v.source_country ?? '')) fail(`vehicle_videos.csv ${v.video_url}: source_country must be KR or INT`);
  if (!v.title || !v.channel_name) fail(`vehicle_videos.csv ${v.video_url}: title and channel_name are required`);
  const url = (await must(db.rpc('normalize_youtube_url', { u: v.video_url ?? '' }), 'normalize url')) as string;
  if (!/^https:\/\/www\.youtube\.com\/(watch\?v=[A-Za-z0-9_-]{11}|@[A-Za-z0-9._-]{3,30}|channel\/UC[A-Za-z0-9_-]{22})$/.test(url)) fail(`vehicle_videos.csv ${v.video_url}: only YouTube video or channel URLs`);
  await must(db.from('vehicle_videos').upsert({ generation_id: gid!, video_url: url, title: v.title, channel_name: v.channel_name, source_country: v.source_country }, { onConflict: 'generation_id,video_url' }), 'video upsert');
  videos++;
}

const EDGE_TYPES = ['SAME_SEGMENT', 'PRICE_NEIGHBOR', 'ASPIRATIONAL', 'ALTERNATIVE'];
const edgeRows = csv('discovery_edges.csv').map((e) => {
  const from = genId.get(e.from_generation_slug!), to = genId.get(e.to_generation_slug!);
  if (!from || !to) fail(`discovery_edges.csv: unknown generation ${e.from_generation_slug} -> ${e.to_generation_slug}`);
  if (from === to) fail(`discovery_edges.csv: self edge ${e.from_generation_slug}`);
  if (!EDGE_TYPES.includes(e.edge_type!)) fail(`discovery_edges.csv: edge_type must be one of ${EDGE_TYPES.join(', ')} (00 D-84)`);
  return { from_generation_id: from, to_generation_id: to, edge_type: e.edge_type, rank: e.rank ? Number(e.rank) : 100 };
});
if (edgeRows.length) await must(db.from('discovery_edges').upsert(edgeRows, { onConflict: 'from_generation_id,to_generation_id,edge_type' }), 'edges');

// 4. trims + prices
async function upsertTrims(rows: Record<string, string>[], file: string) {
  for (const t of rows) {
    const gid = genId.get(t.generation_slug!);
    if (!gid) fail(`${file}: unknown generation ${t.generation_slug}`);
    if (!t.trim_name) fail(`${file}: trim_name missing`);
    let powertrain: unknown = null;
    if (t.powertrain_json) { try { powertrain = JSON.parse(t.powertrain_json); } catch { fail(`${file} ${t.trim_name}: powertrain_json is not JSON`); } }
    await must(db.from('trims').upsert({
      generation_id: gid, market_code: t.market_code, name: t.trim_name, powertrain, drivetrain: t.drivetrain || null,
      official_source_id: t.official_source_url ? officialId.get(t.official_source_url) ?? null : null,
      verified_at: t.verified_at || null,
    }, { onConflict: 'generation_id,market_code,name' }), `${file} ${t.trim_name}`);
  }
}
await upsertTrims(trimsKr, 'trims_kr.csv');
await upsertTrims(csv('trims_review_markets.csv'), 'trims_review_markets.csv');
let prices = 0;
let pricesUpdated = 0;
for (const t of trimsKr) {
  if (!t.price) { warnings.push(`가격 빈 행: ${t.generation_slug} ${t.trim_name} (trim만 넣음, D-33)`); continue; }
  if (!t.valid_from) fail(`trims_kr.csv ${t.trim_name}: price needs valid_from`);
  // D-35/D-90: files without the column are D-35 lists that state VAT; NOT_STATED is shown on browse surfaces only, labelled
  const vat = t.vat_status || 'INCLUDED_STATED';
  if (!['INCLUDED_STATED', 'NOT_STATED'].includes(vat)) fail(`trims_kr.csv ${t.trim_name}: vat_status must be INCLUDED_STATED or NOT_STATED (00 D-90)`);
  const trim = (await must(db.from('trims').select('id').eq('generation_id', genId.get(t.generation_slug!)!).eq('market_code', t.market_code!).eq('name', t.trim_name!).single(), 'trim')) as { id: string };
  const sourceId = t.official_source_url ? officialId.get(t.official_source_url) ?? null : null;
  const exists = (await must(db.from('trim_price_history').select('id,price,source_id,verified_at,vat_status').eq('trim_id', trim.id).eq('valid_from', t.valid_from).maybeSingle(), 'price')) as { id: string; price: number; source_id: string | null; verified_at: string | null; vat_status: string } | null;
  if (exists) {
    // same row seeded earlier (e.g. from the unverified draft): a different price is a new valid_from, never an overwrite;
    // the source and verified_at a person added later are filled in where still empty
    if (exists.vat_status !== vat) fail(`trims_kr.csv ${t.trim_name} ${t.valid_from}: vat_status ${vat} differs from stored ${exists.vat_status} — add a row with a new valid_from instead`);
    if (Number(exists.price) !== Number(t.price)) fail(`trims_kr.csv ${t.trim_name} ${t.valid_from}: price ${t.price} differs from stored ${exists.price} — add a row with a new valid_from instead`);
    const patch = { ...(!exists.source_id && sourceId ? { source_id: sourceId } : {}), ...(!exists.verified_at && t.verified_at ? { verified_at: t.verified_at } : {}) };
    if (Object.keys(patch).length) { await must(db.from('trim_price_history').update(patch).eq('id', exists.id), 'price update'); pricesUpdated++; }
    continue;
  }
  await must(db.from('trim_price_history').insert({ trim_id: trim.id, price: Number(t.price), currency: t.currency || 'KRW', valid_from: t.valid_from, source_id: sourceId, verified_at: t.verified_at || null, vat_status: vat }), 'price insert');
  prices++;
}

// 5. D-93 official KR specs (supabase/seed/trim_specs_kr.csv): numbers as stated on the official KR page / PDF; the row's
//    checked_at is when it was read against that source. Unknown trims or non-numbers stop the run.
const SPEC_KEYS = ['length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'curb_weight_kg', 'seats', 'trunk_l', 'power_ps', 'torque_kgm', 'torque_nm',
  'accel_0_100_s', 'top_speed_kmh', 'fuel_economy_kmpl', 'ev_efficiency_kmkwh', 'ev_range_km', 'battery_kwh'];
let specRows = 0;
for (const r of csv('trim_specs_kr.csv')) {
  const gid = genId.get(r.generation_slug!);
  if (!gid) fail(`trim_specs_kr.csv: unknown generation ${r.generation_slug}`);
  if (!/^https:\/\//.test(r.source_url ?? '') || !r.checked_at) fail(`trim_specs_kr.csv ${r.trim_name}: source_url (https) and checked_at are required (00 D-93)`);
  const specs: Record<string, number> = {};
  for (const k of SPEC_KEYS) {
    const v = (r[k] ?? '').trim();
    if (!v) continue;
    if (!/^\d+(\.\d+)?$/.test(v)) fail(`trim_specs_kr.csv ${r.trim_name} ${k}: "${v}" is not a number`);
    specs[k] = Number(v);
  }
  if (!Object.keys(specs).length) continue;
  const note = (r.source_note ?? '').trim();
  const withNote: Record<string, number | string> = note ? { ...specs, note: note.slice(0, 400) } : specs; // the basis travels with the numbers
  const { data, error } = await db.from('trims').update({ specs: withNote, specs_source_url: r.source_url, specs_checked_at: r.checked_at }).eq('generation_id', gid!).eq('market_code', 'KR').eq('name', r.trim_name!).select('id');
  if (error) fail(`trim_specs_kr.csv ${r.trim_name}: ${error.message}`);
  if (!data?.length) fail(`trim_specs_kr.csv: unknown KR trim "${r.trim_name}" in ${r.generation_slug}`);
  specRows++;
}

console.log(`seed: brands ${brands.length} · segments ${segments.length} · vehicles ${vehicles.length} · generations ${generations.length} · KR trims ${trimsKr.length} · prices +${prices} (filled ${pricesUpdated}) · official sources ${officialId.size} · editor sources ${editorSources} · photos +${photos} · edges ${edgeRows.length} · specs ${specRows} · plates marked ${plateMarked} (re-copy ${plateRecopy}) · photos withdrawn ${PRUNE ? pruned.length : 0} (restored ${restored}) · dealers ${dealers} · ad slots ${slots} · videos ${videos}`);
if (runId) await db.from('seed_runs').update({
  status: 'SUCCEEDED', finished_at: new Date().toISOString(), pruned: PRUNE ? pruned : [],
  counts: { brands: brands.length, generations: generations.length, kr_trims: trimsKr.length, prices, photos, edges: edgeRows.length, specs: specRows, plates_marked: plateMarked, withdrawn: PRUNE ? pruned.length : 0, restored, warnings: warnings.length },
}).eq('id', runId);
for (const w of warnings) console.warn(`  ! ${w}`);
if (!trimsKr.length) console.warn('  ! trims_kr.csv has no rows yet (T3.1: a person fills it from the official price lists)');
