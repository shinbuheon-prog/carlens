// Vehicle Fact Check (T5.1, T5.2): KR trims, price history, verified_at, and FACT claim verification.
// All writes on the editor's client. Prices are entered by a person from official price lists (02 §8); nothing is guessed.
import type { SupabaseClient } from '@supabase/supabase-js';

type Err = { ok: false; status: number; code: string; message: string };
const err = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message });
const dbErr = (e: { code?: string; message: string; details?: string }): Err => err(e.code === '42501' ? 403 : 422, e.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', e.details || e.message);
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export async function createKrTrim(user: SupabaseClient, generationId: string, i: { name: string; fuel?: string | null; drivetrain?: string | null }) {
  if (!i.name?.trim()) return err(422, 'VALIDATION_FAILED', 'trim name is required (as printed on the official price list)');
  const { data, error } = await user.from('trims').insert({ generation_id: generationId, market_code: 'KR', name: i.name.trim(), powertrain: i.fuel ? { fuel: i.fuel } : null, drivetrain: i.drivetrain || null, active: true }).select('id').single();
  if (error) return error.code === '23505' ? err(409, 'DUPLICATE_TRIM', 'this KR trim exists') : dbErr(error);
  return { ok: true as const, id: data.id as string };
}

export async function updateTrim(user: SupabaseClient, id: string, patch: { name?: string; fuel?: string | null; drivetrain?: string | null; active?: boolean }) {
  const next: Record<string, unknown> = {};
  if (patch.name !== undefined) { if (!patch.name.trim()) return err(422, 'VALIDATION_FAILED', 'name is empty'); next.name = patch.name.trim(); }
  if (patch.fuel !== undefined) next.powertrain = patch.fuel ? { fuel: patch.fuel } : null;
  if (patch.drivetrain !== undefined) next.drivetrain = patch.drivetrain || null;
  if (patch.active !== undefined) next.active = !!patch.active;
  if (!Object.keys(next).length) return err(422, 'VALIDATION_FAILED', 'nothing to change');
  const { error } = await user.from('trims').update(next).eq('id', id);
  return error ? dbErr(error) : { ok: true as const };
}

// verified_at: a person re-checked this trim against the official source today (freshness gate, 05 §2)
export async function markVerified(user: SupabaseClient, uid: string, id: string) {
  const { error } = await user.from('trims').update({ verified_at: new Date().toISOString(), verified_by: uid }).eq('id', id);
  return error ? dbErr(error) : { ok: true as const };
}

// New price row; the open row (valid_to null) is closed the day before valid_from (T5.1).
export async function addPrice(user: SupabaseClient, trimId: string, i: { price: number; valid_from: string; source_id?: string | null }) {
  if (!Number.isFinite(i.price) || i.price <= 0 || !Number.isInteger(i.price)) return err(422, 'VALIDATION_FAILED', 'price must be a positive whole number of KRW');
  if (!isDate(i.valid_from)) return err(422, 'VALIDATION_FAILED', 'valid_from must be YYYY-MM-DD');
  const { data: open } = await user.from('trim_price_history').select('id,valid_from').eq('trim_id', trimId).is('valid_to', null);
  for (const o of (open ?? []) as { id: string; valid_from: string }[]) {
    if (o.valid_from >= i.valid_from) return err(409, 'VALIDATION_FAILED', `an open price starts ${o.valid_from}; the new valid_from must be later`);
  }
  const close = new Date(Date.parse(i.valid_from) - 86_400_000).toISOString().slice(0, 10);
  for (const o of (open ?? []) as { id: string }[]) {
    const { error } = await user.from('trim_price_history').update({ valid_to: close }).eq('id', o.id);
    if (error) return dbErr(error);
  }
  const { data, error } = await user.from('trim_price_history').insert({ trim_id: trimId, price: i.price, currency: 'KRW', valid_from: i.valid_from, source_id: i.source_id || null, verified_at: new Date().toISOString() }).select('id').single();
  if (error) return dbErr(error);
  return { ok: true as const, id: data.id as string, closed: (open ?? []).length };
}

// T5.2: FACT claim verification is append-only (D-26); the verifier is the signed-in person.
export async function verifyClaim(user: SupabaseClient, uid: string, claimId: string, i: { result: string; method: string; evidence_source_id?: string | null; note?: string | null }) {
  if (!['VERIFIED', 'CONFLICT', 'UNVERIFIABLE'].includes(i.result)) return err(422, 'VALIDATION_FAILED', 'result must be VERIFIED, CONFLICT or UNVERIFIABLE');
  if (!['OEM_DOC', 'OFFICIAL_SPEC', 'HUMAN'].includes(i.method)) return err(422, 'VALIDATION_FAILED', 'method must be OEM_DOC, OFFICIAL_SPEC or HUMAN');
  if (i.result === 'VERIFIED' && i.method !== 'HUMAN' && !i.evidence_source_id) return err(422, 'VALIDATION_FAILED', 'VERIFIED by an official document needs the evidence source');
  const { data: c } = await user.from('claims').select('claim_type,status').eq('id', claimId).maybeSingle();
  if (!c) return err(404, 'NOT_FOUND', 'claim not found');
  if (c.claim_type !== 'FACT') return err(422, 'VALIDATION_FAILED', 'only FACT claims are verified');
  const { data, error } = await user.from('claim_verifications').insert({ claim_id: claimId, method: i.method, result: i.result, evidence_source_id: i.evidence_source_id || null, note: i.note?.trim() || null, verified_by: uid }).select('id').single();
  if (error) return dbErr(error);
  return { ok: true as const, id: data.id as string };
}
