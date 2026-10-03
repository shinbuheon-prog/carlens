// Catalog desk actions (00 D-83·D-88). Both run on the signed-in user's client so RLS and the DB trigger see a person:
//   listing   ADMIN sets generations.listed_at/listed_by (admin_all policy)
//   photo     an editor marks a vehicle_images row human_checked as themselves (trigger vehicle_images_human_check)
import type { SupabaseClient } from '@supabase/supabase-js';

type R = { ok: true } | { ok: false; status: number; code: string; message: string };

export async function setListing(user: SupabaseClient, uid: string, slug: string, listed: boolean): Promise<R> {
  const patch = listed ? { listed_at: new Date().toISOString(), listed_by: uid } : { listed_at: null, listed_by: null };
  const { data, error } = await user.from('generations').update(patch).eq('slug', slug).select('id');
  if (error) return { ok: false, status: error.code === '42501' ? 403 : 500, code: error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', message: error.message };
  if (!data?.length) return { ok: false, status: 403, code: 'FORBIDDEN', message: 'listing is for ADMIN (or the generation does not exist)' };
  return { ok: true };
}

export async function checkPhoto(user: SupabaseClient, uid: string, imageId: string, checked: boolean): Promise<R> {
  const patch = checked ? { human_checked: true, checked_by: uid, checked_at: new Date().toISOString() } : { human_checked: false, checked_by: null, checked_at: null };
  const { data, error } = await user.from('vehicle_images').update(patch).eq('id', imageId).select('id');
  if (error) return { ok: false, status: error.message.includes('HUMAN_CHECK_REQUIRED') ? 403 : 500, code: error.message.includes('HUMAN_CHECK_REQUIRED') ? 'FORBIDDEN' : 'DB_ERROR', message: error.message };
  if (!data?.length) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'photo not found' };
  return { ok: true };
}
