// Claim review (Session 4). Edits and transitions run on the editor's client (RLS + transition() see the person).
// The before/after audit row is written by the server (editors cannot write workflow_runs).
import type { SupabaseClient } from '@supabase/supabase-js';
import { ClaimPolarity, ClaimType, GlobalDimension } from '@carlens/schemas';
import { PARAPHRASE_KO_MAX_CHARS } from '@carlens/schemas';
import { transition } from '../db/transition';

export const EDITABLE = ['dimension', 'polarity', 'intensity', 'claim_type', 'paraphrase_ko', 'trim_dependent'] as const;
type Patch = Partial<Record<(typeof EDITABLE)[number], unknown>>;
export type ClaimError = { ok: false; status: number; code: string; message: string };

export function validatePatch(p: Patch): string | null {
  const keys = Object.keys(p);
  if (!keys.length) return 'nothing to change';
  const bad = keys.filter((k) => !EDITABLE.includes(k as never));
  if (bad.length) return `not editable: ${bad.join(', ')}`;
  if (p.dimension !== undefined && !GlobalDimension.safeParse(p.dimension).success) return 'dimension must be one of the 10 global dimensions (KR dimensions are never set on claims)';
  if (p.polarity !== undefined && p.polarity !== null && !ClaimPolarity.safeParse(p.polarity).success) return 'polarity must be POS, NEU or NEG';
  if (p.claim_type !== undefined && !ClaimType.safeParse(p.claim_type).success) return 'claim_type must be FACT, OPINION or COMPARISON';
  if (p.intensity !== undefined && ![1, 2, 3].includes(Number(p.intensity))) return 'intensity must be 1, 2 or 3';
  if (p.paraphrase_ko !== undefined && (typeof p.paraphrase_ko !== 'string' || !p.paraphrase_ko.trim() || p.paraphrase_ko.length > PARAPHRASE_KO_MAX_CHARS)) return `paraphrase_ko must be 1–${PARAPHRASE_KO_MAX_CHARS} characters`;
  if (p.trim_dependent !== undefined && typeof p.trim_dependent !== 'boolean') return 'trim_dependent must be true or false';
  return null;
}

export async function editClaim(user: SupabaseClient, log: SupabaseClient, uid: string, id: string, patch: Patch): Promise<{ ok: true } | ClaimError> {
  const bad = validatePatch(patch);
  if (bad) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: bad };
  const cols = EDITABLE.join(',');
  const { data: before } = await user.from('claims').select(cols).eq('id', id).maybeSingle();
  if (!before) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'claim not found' };
  const next = { ...patch, ...(patch.intensity !== undefined ? { intensity: Number(patch.intensity) } : {}), reviewed_by: uid };
  const { data: after, error } = await user.from('claims').update(next).eq('id', id).select(cols).single();
  if (error) {
    const code = error.message === 'CLAIM_IMMUTABLE' ? 'CLAIM_IMMUTABLE' : error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR';
    return { ok: false, status: code === 'CLAIM_IMMUTABLE' ? 409 : code === 'FORBIDDEN' ? 403 : 422, code, message: error.details || error.message };
  }
  await log.from('workflow_runs').insert({
    job_type: 'CLAIM_EDIT', entity_type: 'claim', entity_id: id, actor_type: 'HUMAN', actor_user_id: uid, status: 'SUCCEEDED',
    ended_at: new Date().toISOString(), metrics: { before, after },
  });
  return { ok: true };
}

export async function decideClaim(user: SupabaseClient, log: SupabaseClient, uid: string, id: string, to: string, reason: string | null): Promise<{ ok: true; status: string } | ClaimError> {
  if (to !== 'APPROVED' && to !== 'REJECTED') return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: 'to must be APPROVED or REJECTED' };
  if (to === 'REJECTED' && !reason?.trim()) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: 'a reason is required to reject' };
  const t = await transition(user, log, { entityType: 'claim', entityId: id, toState: to, actor: 'HUMAN', actorUserId: uid, note: reason?.trim() || null });
  if (!t.ok) return { ok: false, status: t.code === 'FORBIDDEN' ? 403 : t.code === 'NOT_FOUND' ? 404 : t.code === 'VALIDATION_FAILED' ? 422 : 409, code: t.code, message: t.detail ?? t.code };
  return { ok: true, status: to };
}
