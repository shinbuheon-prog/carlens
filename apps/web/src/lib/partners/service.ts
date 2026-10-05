// /admin/partners (00 D-104): an ADMIN lists or unlists dealer channels and ad slots, and assigns a slot's page scope
// (hub_footer · brand_footer · partners, D-98) and brand. Runs on the admin's own client (RLS: admin writes), and
// listed_by is the admin — a person decides what is public. Expired rows stay out of the public views by date.
import type { SupabaseClient } from '@supabase/supabase-js';

type R = { ok: true } | { ok: false; status: number; code: string; message: string };
const SCOPES = ['hub_footer', 'brand_footer', 'partners'] as const;

export async function setDealerListed(user: SupabaseClient, uid: string, id: string, listed: boolean): Promise<R> {
  const { data, error } = await user.from('dealer_channels').update(listed ? { listed_at: new Date().toISOString(), listed_by: uid } : { listed_at: null, listed_by: null }).eq('id', id).select('id');
  if (error) return { ok: false, status: error.code === '42501' ? 403 : 500, code: 'DB_ERROR', message: error.message };
  return data?.length ? { ok: true } : { ok: false, status: 404, code: 'NOT_FOUND', message: 'dealer channel not found (or not an admin)' };
}

export async function setSlot(user: SupabaseClient, uid: string, id: string, input: { listed?: boolean; page_scope?: string; brand_slug?: string | null }): Promise<R> {
  const patch: Record<string, unknown> = {};
  if (input.page_scope !== undefined) {
    if (!SCOPES.includes(input.page_scope as never)) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: `page_scope must be ${SCOPES.join(', ')} (D-98)` };
    patch.page_scope = input.page_scope;
  }
  if (input.brand_slug !== undefined) {
    if (input.brand_slug === null || input.brand_slug === '') patch.brand_id = null;
    else {
      const { data: b } = await user.from('brands').select('id').eq('slug', input.brand_slug).maybeSingle();
      if (!b) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: `unknown brand ${input.brand_slug}` };
      patch.brand_id = b.id;
    }
  }
  if (input.listed !== undefined) Object.assign(patch, input.listed ? { listed_at: new Date().toISOString(), listed_by: uid } : { listed_at: null, listed_by: null });
  if (!Object.keys(patch).length) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: 'nothing to change' };
  const { data, error } = await user.from('ad_slots').update(patch).eq('id', id).select('id');
  if (error) return { ok: false, status: error.code === '42501' ? 403 : error.code === '23514' ? 422 : 500, code: 'DB_ERROR', message: error.message };
  return data?.length ? { ok: true } : { ok: false, status: 404, code: 'NOT_FOUND', message: 'ad slot not found (or not an admin)' };
}
