// Copy a checked Commons photo into the public vehicle-images bucket (00 D-91) so pages do not hotlink Commons.
// Server only (service role). Only Commons hosts are fetched (no open proxy), one photo at a time, with an identifying UA.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LlmCall } from '../agents/llm';

export const IMAGE_BUCKET = 'vehicle-images';
export const MIRROR_WIDTHS = [1600, 800] as const;
const UA = 'carlens/1.0 (https://carlens-pi.vercel.app; copies of licensed Commons photos after human check)';
const ALLOWED_HOSTS = ['commons.wikimedia.org', 'upload.wikimedia.org', 'live.staticflickr.com', 'images.unsplash.com', 'images.pexels.com']; // D-83 sources
const MAX_BYTES = 5 * 1024 * 1024;

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
type Row = { id: string; generation_id: string; image_url: string | null; storage_path: string | null; human_checked: boolean; blur_regions: Region[]; changes: string | null };
export type Region = { x: number; y: number; w: number; h: number }; // fractions of width / height (0..1)
export const BLUR_NOTE = '번호판 흐림 처리';

export function validRegions(v: unknown): Region[] | null {
  if (!Array.isArray(v) || v.length > 8) return null;
  const ok = v.every((r) => r && typeof r === 'object' && ['x', 'y', 'w', 'h'].every((k) => typeof (r as Record<string, unknown>)[k] === 'number')
    && (r as Region).x >= 0 && (r as Region).y >= 0 && (r as Region).w > 0.005 && (r as Region).h > 0.005 && (r as Region).x + (r as Region).w <= 1.0001 && (r as Region).y + (r as Region).h <= 1.0001);
  return ok ? (v as Region[]).map((r) => ({ x: +r.x.toFixed(4), y: +r.y.toFixed(4), w: +r.w.toFixed(4), h: +r.h.toFixed(4) })) : null;
}

// Blur each region in place (plates): strong gaussian blur on the region only, rest of the photo untouched.
export async function blurRegions(source: ArrayBuffer, regions: Region[]): Promise<ArrayBuffer> {
  if (!regions.length) return source;
  const sharp = (await import('sharp')).default;
  const img = sharp(Buffer.from(source));
  const { width = 0, height = 0, format } = await img.metadata();
  const parts = await Promise.all(regions.map(async (r) => {
    const left = Math.max(0, Math.floor(r.x * width)), top = Math.max(0, Math.floor(r.y * height));
    const w = Math.max(1, Math.min(width - left, Math.ceil(r.w * width))), h = Math.max(1, Math.min(height - top, Math.ceil(r.h * height)));
    const input = await sharp(Buffer.from(source)).extract({ left, top, width: w, height: h }).blur(Math.max(8, Math.round(Math.min(w, h) / 3))).toBuffer();
    return { input, left, top };
  }));
  const out = await img.composite(parts).toFormat(format === 'png' ? 'png' : format === 'webp' ? 'webp' : 'jpeg', { quality: 88 }).toBuffer();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}
export type MirrorResult = { ok: true; storage_path: string } | { ok: false; reason: string };

export function sizedUrl(url: string, width: number): string {
  return url.includes('width=') ? url.replace(/([?&])width=\d+/, `$1width=${width}`) : `${url}${url.includes('?') ? '&' : '?'}width=${width}`;
}

// one photo from an allowed D-83 host at about `width` px (Commons serves sized copies); image types only
export async function fetchImage(url: string, width: number, fetcher: Fetcher = fetch): Promise<{ ok: true; body: ArrayBuffer; type: string } | { ok: false; reason: string }> {
  let host: string;
  try { host = new URL(url).hostname; } catch { return { ok: false, reason: 'bad url' }; }
  if (!ALLOWED_HOSTS.includes(host)) return { ok: false, reason: `host ${host} not allowed` };
  const res = await fetcher(url.includes('/wiki/Special:FilePath/') ? sizedUrl(url, width) : url, { headers: { 'user-agent': UA }, redirect: 'follow' });
  const type = res.headers.get('content-type')?.split(';')[0] ?? '';
  if (!res.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) return { ok: false, reason: `fetch ${width}px: ${res.status} ${type}` };
  return { ok: true, body: await res.arrayBuffer(), type };
}

// The file name carries a version of the blur boxes (copies are cached for a year): a blurred copy gets a new URL, so
// a browser or CDN that cached the unblurred copy never shows it again. No boxes -> the plain name (unchanged URLs).
export function blurVersion(regions: Region[] | null | undefined): string {
  if (!regions?.length) return '';
  let h = 2166136261;
  for (const c of JSON.stringify(regions)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `b${h.toString(36)}`;
}
export function pathFor(row: Pick<Row, 'id' | 'generation_id'> & { blur_regions?: Region[] | null }, width: number, ext: string): string {
  const v = blurVersion(row.blur_regions);
  return `${IMAGE_BUCKET}/${row.generation_id}/${row.id}${v ? `-${v}` : ''}-${width}.${ext}`;
}
// a stored copy is stale when its name does not carry the current blur version (blurred before versioned names)
export function copyIsStale(row: { storage_path: string | null; blur_regions: Region[] | null }): boolean {
  if (!row.storage_path) return false;
  const v = blurVersion(row.blur_regions);
  return v ? !row.storage_path.includes(`-${v}-`) : false;
}

// llm: when given, a photo without blur regions first goes through the plate detector (lib/catalog/plates, once per photo)
export async function mirrorPhoto(svc: SupabaseClient, imageId: string, fetcher: Fetcher = fetch, llm: LlmCall | null = null): Promise<MirrorResult> {
  const { data, error } = await svc.from('vehicle_images').select('id,generation_id,image_url,storage_path,human_checked,blur_regions,changes').eq('id', imageId).maybeSingle();
  if (error || !data) return { ok: false, reason: error?.message ?? 'not found' };
  const row = data as Row;
  if (!row.human_checked) return { ok: false, reason: 'not checked' };
  if (row.storage_path && !copyIsStale(row)) return { ok: true, storage_path: row.storage_path };
  if (!row.image_url) return { ok: false, reason: 'no image_url' };
  let host: string;
  try { host = new URL(row.image_url).hostname; } catch { return { ok: false, reason: 'bad url' }; }
  if (!ALLOWED_HOSTS.includes(host)) return { ok: false, reason: `host ${host} not allowed` };

  if (llm && !(row.blur_regions ?? []).length) {
    const { detectPlates } = await import('./plates');
    const img = await fetchImage(row.image_url, 1024, fetcher);
    const d = img.ok ? await detectPlates(svc, llm, row.id, img.body) : { ok: false as const, reason: img.reason };
    if (d.ok) row.blur_regions = d.regions;
    else console.warn(`plate detect ${row.id}: ${d.reason}`); // the copy goes ahead; the editor saw the photo when checking it
  }

  const uploaded: string[] = [];
  for (const w of MIRROR_WIDTHS) {
    const res = await fetcher(row.image_url.includes('/wiki/Special:FilePath/') ? sizedUrl(row.image_url, w) : row.image_url, { headers: { 'user-agent': UA }, redirect: 'follow' });
    const type = res.headers.get('content-type')?.split(';')[0] ?? '';
    if (!res.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) return { ok: false, reason: `fetch ${w}px: ${res.status} ${type}` };
    const raw = await res.arrayBuffer();
    const body = await blurRegions(raw, row.blur_regions ?? []);
    if (body.byteLength > MAX_BYTES) return { ok: false, reason: `fetch ${w}px: ${body.byteLength} bytes` };
    const path = pathFor(row, w, type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg');
    const up = await svc.storage.from(IMAGE_BUCKET).upload(path.slice(IMAGE_BUCKET.length + 1), new Blob([body], { type }), { upsert: true, contentType: type, cacheControl: '31536000' });
    if (up.error) return { ok: false, reason: `upload ${w}px: ${up.error.message}` };
    uploaded.push(path);
  }
  const blurred = (row.blur_regions ?? []).length > 0;
  // the credit line says what was changed (CC BY-SA): add the note when blurred, drop it when the regions were cleared
  const base = (row.changes ?? '').split(' · ').filter((x) => x && x !== BLUR_NOTE);
  const changes = (blurred ? [...base, BLUR_NOTE] : base).join(' · ') || null;
  const { error: e2 } = await svc.from('vehicle_images').update({ storage_path: uploaded[0], changes }).eq('id', row.id);
  if (e2) return { ok: false, reason: e2.message };
  return { ok: true, storage_path: uploaded[0]! };
}

// Checked photos still served from Commons (checked before D-91, or a copy that failed) or with a stale blurred copy:
// copy up to `limit`, one by one.
export async function pendingCopies(svc: SupabaseClient): Promise<string[]> {
  const { data } = await svc.from('vehicle_images').select('id,storage_path,blur_regions').eq('human_checked', true).is('withdrawn_at', null);
  return ((data ?? []) as { id: string; storage_path: string | null; blur_regions: Region[] | null }[]).filter((r) => !r.storage_path || copyIsStale(r)).map((r) => r.id);
}
export async function mirrorPending(svc: SupabaseClient, limit = 20, fetcher: Fetcher = fetch, pauseMs = 800, llm: LlmCall | null = null) {
  const ids = (await pendingCopies(svc)).slice(0, limit);
  const results: { id: string; result: MirrorResult }[] = [];
  for (const id of ids) {
    results.push({ id, result: await mirrorPhoto(svc, id, fetcher, llm) });
    if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return results;
}
