// Trim Mapping Desk (T5.5): a person confirms review trim ↔ KR trim, equivalence, delta notes and the 14-axis
// applicability, then the review moves to MAPPED as HUMAN. Everything runs on the editor's client (D-22).
// Order matters for the deferred "CONFIRMED has 14 rows" trigger: mapping PROPOSED -> 14 rows -> status CONFIRMED.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ALL_DIMENSIONS } from '../agents/matcher';
import { transition } from '../db/transition';

const EQUIV = ['SAME', 'CLOSE', 'DIFFERENT_POWERTRAIN', 'NOT_SOLD', 'UNKNOWN']; // UNKNOWN: reviewed trim not named (D-119), no KR trim
const APPL = ['APPLICABLE', 'PARTIAL', 'NOT_APPLICABLE'];

export type ConfirmInput = {
  review_id: string;
  review_trim_id?: string | null; // an existing trim the reviewer drove
  review_trim?: { name: string; market_code: string } | null; // or a new review-market trim, named as in the review
  kr_trim_id: string | null; // null only with UNKNOWN
  equivalence: string;
  delta_notes?: string | null;
  dimensions: Record<string, string>;
};
type Err = { ok: false; status: number; code: string; message: string };
const err = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message });

export function validateConfirm(i: ConfirmInput): string | null {
  if (!i.review_id) return 'review_id is required';
  if (!EQUIV.includes(i.equivalence)) return `equivalence must be one of ${EQUIV.join(', ')}`;
  if ((i.equivalence === 'UNKNOWN') !== !i.kr_trim_id) return 'kr_trim_id is required, except with UNKNOWN where it must be empty';
  if (!i.review_trim_id && !(i.review_trim?.name?.trim() && /^[A-Z]{2}$/.test(i.review_trim?.market_code ?? ''))) return 'give review_trim_id or review_trim {name, market_code}';
  const dims = i.dimensions ?? {};
  const missing = ALL_DIMENSIONS.filter((d) => !APPL.includes(dims[d] ?? ''));
  if (missing.length) return `applicability needed for all 14 dimensions (missing or invalid: ${missing.join(', ')})`;
  if (i.equivalence !== 'SAME' && !i.delta_notes?.trim()) return 'delta_notes are required when the trims are not the SAME';
  return null;
}

export async function confirmMapping(user: SupabaseClient, log: SupabaseClient, uid: string, i: ConfirmInput): Promise<{ ok: true; mapping_id: string; reused: boolean } | Err> {
  const bad = validateConfirm(i);
  if (bad) return err(422, 'VALIDATION_FAILED', bad);
  const { data: review } = await user.from('reviews').select('id,status,generation_id').eq('id', i.review_id).maybeSingle();
  if (!review) return err(404, 'NOT_FOUND', 'review not found');
  if (review.status !== 'MATCHED' && review.status !== 'NEEDS_HUMAN') return err(409, 'TRANSITION_NOT_ALLOWED', `review is ${review.status}; run the matcher first`);
  let genId = review.generation_id as string | null;
  if (i.kr_trim_id) {
    const { data: kr } = await user.from('trims').select('id,generation_id,market_code').eq('id', i.kr_trim_id).maybeSingle();
    if (!kr || kr.market_code !== 'KR') return err(422, 'VALIDATION_FAILED', 'kr_trim_id must be a KR trim');
    if (genId && kr.generation_id !== genId) return err(422, 'VALIDATION_FAILED', 'KR trim belongs to another generation');
    genId = kr.generation_id as string;
  }
  if (!genId) return err(422, 'VALIDATION_FAILED', 'review generation unknown');

  // review trim: existing, or created by the editor with the name the reviewer used
  let reviewTrimId = i.review_trim_id ?? null;
  if (!reviewTrimId) {
    const name = i.review_trim!.name.trim();
    const market = i.review_trim!.market_code;
    const { data: found } = await user.from('trims').select('id').eq('generation_id', genId).eq('market_code', market).eq('name', name).maybeSingle();
    if (found) reviewTrimId = found.id as string;
    else {
      const { data: created, error } = await user.from('trims').insert({ generation_id: genId, market_code: market, name, active: true }).select('id').single();
      if (error) return err(error.code === '42501' ? 403 : 422, error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', error.message);
      reviewTrimId = created.id as string;
    }
  }
  if (i.equivalence === 'SAME' && reviewTrimId !== i.kr_trim_id && (i.review_trim?.market_code ?? 'KR') === 'KR') {
    return err(422, 'VALIDATION_FAILED', 'a KR review maps to its own trim (review trim = KR trim)');
  }

  // one CONFIRMED mapping per review trim (C-14): reuse it when it already exists
  const { data: confirmed } = await user.from('trim_mappings').select('id,kr_trim_id').eq('review_trim_id', reviewTrimId).eq('status', 'CONFIRMED').maybeSingle();
  let mappingId: string;
  let reused = false;
  if (confirmed) {
    if (confirmed.kr_trim_id !== i.kr_trim_id) return err(409, 'MAPPING_EXISTS', 'this review trim is already confirmed to another KR trim');
    mappingId = confirmed.id as string;
    reused = true;
  } else {
    const q = user.from('trim_mappings').select('id').eq('review_trim_id', reviewTrimId).eq('status', 'PROPOSED');
    const { data: proposed } = await (i.kr_trim_id ? q.eq('kr_trim_id', i.kr_trim_id) : q.is('kr_trim_id', null)).maybeSingle();
    if (proposed) {
      mappingId = proposed.id as string;
      const u = await user.from('trim_mappings').update({ equivalence: i.equivalence, delta_notes: i.delta_notes?.trim() || null }).eq('id', mappingId);
      if (u.error) return err(422, 'DB_ERROR', u.error.message);
    } else {
      const { data: m, error } = await user.from('trim_mappings').insert({ review_trim_id: reviewTrimId, kr_trim_id: i.kr_trim_id, equivalence: i.equivalence, delta_notes: i.delta_notes?.trim() || null, status: 'PROPOSED' }).select('id').single();
      if (error) return err(error.code === '42501' ? 403 : 422, error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', error.message);
      mappingId = m.id as string;
    }
    const dims = await user.from('trim_mapping_dimensions').upsert(ALL_DIMENSIONS.map((d) => ({ mapping_id: mappingId, dimension: d, applicability: i.dimensions[d] })), { onConflict: 'mapping_id,dimension' });
    if (dims.error) return err(422, 'DB_ERROR', dims.error.message);
    const c = await user.from('trim_mappings').update({ status: 'CONFIRMED', reviewed_by: uid, reviewed_at: new Date().toISOString() }).eq('id', mappingId);
    if (c.error) return err(422, c.error.message === 'VALIDATION_FAILED' ? 'VALIDATION_FAILED' : 'DB_ERROR', c.error.details || c.error.message);
  }
  const ru = await user.from('reviews').update({ reviewed_trim_id: reviewTrimId }).eq('id', i.review_id);
  if (ru.error) return err(422, 'DB_ERROR', ru.error.message);
  const t = await transition(user, log, { entityType: 'review', entityId: i.review_id, toState: 'MAPPED', actor: 'HUMAN', actorUserId: uid, note: `mapping ${mappingId}${reused ? ' (reused)' : ''}` });
  if (!t.ok) return err(t.code === 'FORBIDDEN' ? 403 : 409, t.code, t.detail ?? t.code);
  return { ok: true, mapping_id: mappingId, reused };
}
