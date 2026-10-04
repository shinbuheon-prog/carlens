// Copy a checked Commons photo into the public vehicle-images bucket (00 D-91) so pages do not hotlink Commons.
// Server only (service role). Only Commons hosts are fetched (no open proxy), one photo at a time, with an identifying UA.
import type { SupabaseClient } from '@supabase/supabase-js';

export const IMAGE_BUCKET = 'vehicle-images';
export const MIRROR_WIDTHS = [1600, 800] as const;
const UA = 'carlens/1.0 (https://carlens-pi.vercel.app; copies of licensed Commons photos after human check)';
const ALLOWED_HOSTS = ['commons.wikimedia.org', 'upload.wikimedia.org', 'live.staticflickr.com', 'images.unsplash.com', 'images.pexels.com']; // D-83 sources
const MAX_BYTES = 5 * 1024 * 1024;

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
type Row = { id: string; generation_id: string; image_url: string | null; storage_path: string | null; human_checked: boolean };
export type MirrorResult = { ok: true; storage_path: string } | { ok: false; reason: string };

export function sizedUrl(url: string, width: number): string {
  return url.includes('width=') ? url.replace(/([?&])width=\d+/, `$1width=${width}`) : `${url}${url.includes('?') ? '&' : '?'}width=${width}`;
}

export function pathFor(row: Pick<Row, 'id' | 'generation_id'>, width: number, ext: string): string {
  return `${IMAGE_BUCKET}/${row.generation_id}/${row.id}-${width}.${ext}`;
}

export async function mirrorPhoto(svc: SupabaseClient, imageId: string, fetcher: Fetcher = fetch): Promise<MirrorResult> {
  const { data, error } = await svc.from('vehicle_images').select('id,generation_id,image_url,storage_path,human_checked').eq('id', imageId).maybeSingle();
  if (error || !data) return { ok: false, reason: error?.message ?? 'not found' };
  const row = data as Row;
  if (!row.human_checked) return { ok: false, reason: 'not checked' };
  if (row.storage_path) return { ok: true, storage_path: row.storage_path };
  if (!row.image_url) return { ok: false, reason: 'no image_url' };
  let host: string;
  try { host = new URL(row.image_url).hostname; } catch { return { ok: false, reason: 'bad url' }; }
  if (!ALLOWED_HOSTS.includes(host)) return { ok: false, reason: `host ${host} not allowed` };

  const uploaded: string[] = [];
  for (const w of MIRROR_WIDTHS) {
    const res = await fetcher(row.image_url.includes('/wiki/Special:FilePath/') ? sizedUrl(row.image_url, w) : row.image_url, { headers: { 'user-agent': UA }, redirect: 'follow' });
    const type = res.headers.get('content-type')?.split(';')[0] ?? '';
    if (!res.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) return { ok: false, reason: `fetch ${w}px: ${res.status} ${type}` };
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return { ok: false, reason: `fetch ${w}px: ${body.byteLength} bytes` };
    const path = pathFor(row, w, type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg');
    const up = await svc.storage.from(IMAGE_BUCKET).upload(path.slice(IMAGE_BUCKET.length + 1), new Blob([body], { type }), { upsert: true, contentType: type, cacheControl: '31536000' });
    if (up.error) return { ok: false, reason: `upload ${w}px: ${up.error.message}` };
    uploaded.push(path);
  }
  const { error: e2 } = await svc.from('vehicle_images').update({ storage_path: uploaded[0] }).eq('id', row.id);
  if (e2) return { ok: false, reason: e2.message };
  return { ok: true, storage_path: uploaded[0]! };
}

// Checked photos still served from Commons (checked before D-91, or a copy that failed): copy up to `limit`, one by one.
export async function mirrorPending(svc: SupabaseClient, limit = 20, fetcher: Fetcher = fetch, pauseMs = 800) {
  const { data } = await svc.from('vehicle_images').select('id').eq('human_checked', true).is('storage_path', null).limit(limit);
  const results: { id: string; result: MirrorResult }[] = [];
  for (const { id } of (data ?? []) as { id: string }[]) {
    results.push({ id, result: await mirrorPhoto(svc, id, fetcher) });
    if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return results;
}
