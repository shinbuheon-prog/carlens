// /admin/videos (00 F10 · roadmap V2): an ADMIN who opened the video lists it on the vehicle hub. Listing records the
// check (checked_at / checked_by = that admin) in the same write; unlisting keeps the check. Runs on the admin's own
// client (RLS: admin writes) so a person, never the seed or an agent, decides what is public.
import type { SupabaseClient } from '@supabase/supabase-js';

type R = { ok: true } | { ok: false; status: number; code: string; message: string };

export async function setVideoListed(user: SupabaseClient, uid: string, id: string, listed: boolean): Promise<R> {
  const now = new Date().toISOString();
  const patch = listed ? { checked_at: now, checked_by: uid, listed_at: now } : { listed_at: null };
  const { data, error } = await user.from('vehicle_videos').update(patch).eq('id', id).select('id');
  if (error) return { ok: false, status: error.code === '42501' ? 403 : error.code === '23514' ? 422 : 500, code: 'DB_ERROR', message: error.message };
  return data?.length ? { ok: true } : { ok: false, status: 404, code: 'NOT_FOUND', message: 'video not found (or not an admin)' };
}
