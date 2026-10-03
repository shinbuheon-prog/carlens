// Dream Garage (00 D-85): anonymous, no login. The visitor key is HMAC(server secret, session cookie) — the cookie value
// itself is never stored. Only the server (service role) touches garage_items; the browser calls /api/v1/garage.
import { createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const GARAGE_MAX = 30;
export const SURFACES = ['DISCOVER', 'VEHICLE_HUB', 'COMPARE', 'GARAGE', 'NEXT_CAR'] as const;

export function visitorKey(sessionId: string): string {
  const s = process.env.PREVIEW_TOKEN_SECRET;
  if (!s) throw new Error('PREVIEW_TOKEN_SECRET must be set on the server (also keys the garage visitor hash)');
  return createHmac('sha256', s).update(`garage:${sessionId}`).digest('hex');
}

export async function listGarage(svc: SupabaseClient, key: string): Promise<string[]> {
  const { data, error } = await svc.from('garage_items').select('generations(slug,listed_at)').eq('visitor_key_hash', key).is('deleted_at', null).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  // a generation taken off the browse surfaces disappears from the garage too
  return ((data ?? []) as unknown as { generations: { slug: string; listed_at: string | null } | null }[])
    .filter((r) => r.generations?.listed_at).map((r) => r.generations!.slug);
}

export type GarageResult = { ok: true; slugs: string[] } | { ok: false; status: number; code: string; message: string };

export async function addToGarage(svc: SupabaseClient, key: string, slug: string, surface: string | null): Promise<GarageResult> {
  const { data: g } = await svc.from('generations').select('id,listed_at').eq('slug', slug).maybeSingle();
  if (!g || !g.listed_at) return { ok: false, status: 404, code: 'NOT_FOUND', message: `generation ${slug}` };
  const current = await listGarage(svc, key);
  if (current.includes(slug)) return { ok: true, slugs: current };
  if (current.length >= GARAGE_MAX) return { ok: false, status: 409, code: 'GARAGE_FULL', message: `up to ${GARAGE_MAX} cars` };
  const { error } = await svc.from('garage_items').insert({ visitor_key_hash: key, generation_id: g.id, source_surface: SURFACES.includes(surface as never) ? surface : null });
  if (error && error.code !== '23505') return { ok: false, status: 500, code: 'DB_ERROR', message: error.message };
  return { ok: true, slugs: await listGarage(svc, key) };
}

export async function removeFromGarage(svc: SupabaseClient, key: string, slug: string): Promise<GarageResult> {
  const { data: g } = await svc.from('generations').select('id').eq('slug', slug).maybeSingle();
  if (g) await svc.from('garage_items').update({ deleted_at: new Date().toISOString() }).eq('visitor_key_hash', key).eq('generation_id', g.id).is('deleted_at', null);
  return { ok: true, slugs: await listGarage(svc, key) };
}
