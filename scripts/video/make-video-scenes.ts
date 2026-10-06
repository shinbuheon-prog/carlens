// D-102 / D-105 video pipeline, step 1: scene JSON for one listed car in one of four formats, from public data only.
// Usage: pnpm video:scenes --car <brand>/<model> | <generation_slug> --format price_ladder|photo_tour|spec_glance|consensus [--out dist/video]
//   Reads only the public v_* views with the anon key (NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY, or
//   the local stack via `supabase status`). Photos are the rights-checked rows of v_vehicle_images (D-83, D-91/D-97:
//   plate-blurred copies only), fetched once from our public bucket or the Commons page they came from, with the
//   D-91 User-Agent. Spec check dates come from supabase/seed/trim_specs_kr.csv (the view carries the source, not the date).
//   Output: dist/video/<generation>/<format>/scenes.json + photos/. Exit 2 when there is nothing to make a video from
//   (consensus without a PUBLISHED TIER_A report, no checked photo, no official price/spec), 1 on any other error.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { parseCsv } from '../../packages/schemas/src/csv';
import type { BrowseHub, VehicleImage } from '../../apps/web/src/lib/public/browse';
import { composeScenes, FORMATS, licenseLabel, photoCredit, SceneError, totalSeconds, type ConsensusRow, type Format, type Photo, type SceneFile } from './scenes';

export { FORMATS, SceneError } from './scenes';
export type { Format, Photo, Scene, SceneFile } from './scenes';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// photo hosts a checked row may point at (D-83 sources); anything else is skipped, never fetched
const ALLOWED_HOSTS = ['commons.wikimedia.org', 'upload.wikimedia.org', 'live.staticflickr.com', 'images.unsplash.com', 'images.pexels.com'];
const USER_AGENT = 'carlens-video/1.0 (+https://github.com/shinbuheon-prog/carlens; D-91 one file at a time)';

// "출처: carlens" domain: CARLENS_PUBLIC_URL (ticket) → VIDEO_SITE_URL / NEXT_PUBLIC_SITE_URL (D-105)
export function siteUrl(): string {
  return (process.env.CARLENS_PUBLIC_URL || process.env.VIDEO_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://carlens-pi.vercel.app').replace(/\/$/, '');
}

function connect() {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!url || !anon) {
    try {
      const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
      const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
      url = get('API_URL'); anon = get('ANON_KEY');
    } catch { /* reported below */ }
  }
  if (!url || !anon) throw new SceneError('no database: set NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY (anon, read-only) or run `supabase start`', 1);
  return { url, db: createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function fetchPhotos(baseUrl: string, imgs: VehicleImage[], dir: string, max: number): Promise<Photo[]> {
  mkdirSync(path.join(dir, 'photos'), { recursive: true });
  const photos: Photo[] = [];
  for (const p of imgs) {
    if (photos.length >= max) break;
    const src = p.storage_path ? `${baseUrl}/storage/v1/object/public/${p.storage_path}` : p.image_url;
    if (!src) continue;
    if (!src.startsWith(baseUrl) && !ALLOWED_HOSTS.includes(new URL(src).hostname)) continue;
    const file = path.join('photos', `${p.image_id}.jpg`);
    if (!existsSync(path.join(dir, file))) {
      const res = await fetch(src, { headers: { 'user-agent': USER_AGENT } });
      if (!res.ok) { console.error(`photo ${p.image_id}: HTTP ${res.status}, skipped`); continue; }
      writeFileSync(path.join(dir, file), Buffer.from(await res.arrayBuffer()));
    }
    photos.push({ id: p.image_id, author: p.author, license: p.license, license_label: licenseLabel(p.license), license_url: p.license_url, source_page_url: p.source_page_url, changes: p.changes, file, credit: photoCredit(p) });
  }
  return photos;
}

export async function buildScenes(car: string, format: Format, outRoot: string): Promise<{ dir: string; file: SceneFile }> {
  const { url, db } = connect();
  const q = db.from('v_browse_hub').select('*');
  const { data: hubs, error } = await (car.includes('/')
    ? q.eq('brand_slug', car.split('/')[0]!).eq('model_slug', car.split('/')[1]!).order('start_year', { ascending: false, nullsFirst: false })
    : q.eq('generation_slug', car));
  if (error) throw new SceneError(`v_browse_hub: ${error.message}`, 1);
  const hub = (hubs?.[0] ?? null) as BrowseHub | null;
  if (!hub) throw new SceneError(`${car}: not a listed car (D-88)`, 2);
  if (format === 'consensus' && !(hub.tier === 'TIER_A' && hub.has_review_intelligence)) throw new SceneError(`${car}: consensus format needs a PUBLISHED TIER_A report; this car has none published`, 2);

  const { data: imgs, error: ie } = await db.from('v_vehicle_images').select('*').eq('generation_slug', hub.generation_slug).order('sort_order');
  if (ie) throw new SceneError(`v_vehicle_images: ${ie.message}`, 1);
  const dir = path.join(outRoot, hub.generation_slug, format);
  const photos = await fetchPhotos(url, (imgs ?? []) as VehicleImage[], dir, format === 'photo_tour' ? 5 : 2);

  let consensus: ConsensusRow[] = [];
  if (format === 'consensus') {
    const { data, error: ce } = await db.from('v_consensus_latest').select('dimension,scope,pos,neu,neg,review_count,source_count,insufficient,grade,as_of,algorithm_version').eq('generation_slug', hub.generation_slug).eq('scope', 'GLOBAL');
    if (ce) throw new SceneError(`v_consensus_latest: ${ce.message}`, 1);
    consensus = (data ?? []) as ConsensusRow[];
  }
  const csv = path.join(ROOT, 'supabase', 'seed', 'trim_specs_kr.csv');
  const specCheckedAt = existsSync(csv) ? parseCsv(readFileSync(csv, 'utf8')).filter((r) => r.generation_slug === hub.generation_slug).map((r) => r.checked_at ?? '').filter(Boolean) : [];

  const file = composeScenes({ hub, photos, format, site: siteUrl(), made_at: new Date().toISOString(), consensus, specCheckedAt });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify(file, null, 2) + '\n');
  return { dir, file };
}

export function argValue(args: string[], name: string): string | undefined {
  const k = args.indexOf(name);
  return k >= 0 && args[k + 1] && !args[k + 1]!.startsWith('--') ? args[k + 1] : undefined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const car = argValue(args, '--car') ?? args.find((a) => !a.startsWith('--') && a.includes('/'));
  const format = (argValue(args, '--format') ?? '') as Format;
  const outRoot = path.resolve(ROOT, argValue(args, '--out') ?? 'dist/video');
  if (!car || !FORMATS.includes(format)) { console.error(`usage: pnpm video:scenes --car <brand>/<model>|<generation_slug> --format ${FORMATS.join('|')} [--out dist/video]`); process.exit(1); }
  buildScenes(car, format, outRoot)
    .then(({ dir, file }) => console.log(`${file.scenes.length} scenes · ${totalSeconds(file).toFixed(1)} s (${format}) -> ${path.join(dir, 'scenes.json')}`))
    .catch((e: unknown) => { console.error(String(e instanceof Error ? e.message : e)); process.exitCode = e instanceof SceneError ? e.exitCode : 1; });
}
