// Bulk mapping (00 D-119 MAPPING_BULK_CONFIRM): the person ticks reviews on the mapping list and confirms them at once.
// The plan per review is fixed and shown before the click:
//   KR review with a matched trim        -> SAME to that trim, every axis applicable (D-15)
//   reviewed trim matches KR trims        -> CLOSE to the top-scored one (same model token = same engine name);
//                                            ties keep the first and list the others in the note; overseas axis defaults
//   no reviewed trim / no KR trim matches -> UNKNOWN ("트림 확인 안 됨"), no KR trim, trim-dependent axes PARTIAL
// Confirming still goes through confirmMapping as HUMAN, one review at a time (rule 9: no mapping without a person).
import type { SupabaseClient } from '@supabase/supabase-js';
import { ALL_DIMENSIONS, rankCandidates, runMatcher } from '../agents/matcher';
import { confirmMapping } from './service';
import { marketLabel, noteTemplate, overseasDefaults } from './presets';

export const UNKNOWN_TRIM_NAME = '트림 미확인';
const TRIM_DEPENDENT = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY'];

export type BulkReview = { id: string; market: string | null; candidate: string | null };
export type BulkPlan = { equivalence: 'SAME' | 'CLOSE' | 'UNKNOWN'; kr_trim_id: string | null; kr_trim_name: string | null; review_trim_name: string; delta_notes: string | null; dimensions: Record<string, string> };

export function planBulk(r: BulkReview, kr: { id: string; name: string }[]): BulkPlan | { error: string } {
  if (!r.market) return { error: '리뷰 시장 미상' };
  const ranked = rankCandidates(r.candidate, kr);
  const best = ranked.best;
  if (r.market === 'KR') {
    if (!best) return { error: '국내 리뷰인데 트림이 맞지 않음: 개별 매핑' };
    return { equivalence: 'SAME', kr_trim_id: best.kr_trim_id, kr_trim_name: best.name, review_trim_name: best.name, delta_notes: null, dimensions: Object.fromEntries(ALL_DIMENSIONS.map((d) => [d, 'APPLICABLE'])) };
  }
  if (best && r.candidate) {
    const others = ranked.candidates.filter((c) => c.score === best.score && c.kr_trim_id !== best.kr_trim_id).map((c) => c.name);
    const note = noteTemplate({ market: r.market, reviewTrim: r.candidate, krTrim: best.name, equivalence: 'CLOSE' }) + (others.length ? ` 국내 트림 후보가 여럿(${[best.name, ...others].join(', ')}), 패키지 확인 안 됨.` : '');
    return { equivalence: 'CLOSE', kr_trim_id: best.kr_trim_id, kr_trim_name: best.name, review_trim_name: r.candidate.trim(), delta_notes: note, dimensions: overseasDefaults(ALL_DIMENSIONS) };
  }
  const dims = overseasDefaults(ALL_DIMENSIONS);
  for (const d of TRIM_DEPENDENT) dims[d] = 'PARTIAL';
  return { equivalence: 'UNKNOWN', kr_trim_id: null, kr_trim_name: null, review_trim_name: UNKNOWN_TRIM_NAME, delta_notes: `${marketLabel(r.market)} 사양, 리뷰 차량 트림 확인 안 됨${r.candidate ? `(리뷰 표기 "${r.candidate}"와 맞는 국내 트림 없음)` : ''}. 국내 트림과의 차이는 판단하지 않음.`, dimensions: dims };
}

type Row = { id: string; status: string; generation_id: string | null; market_code: string | null; test_conditions: { reviewed_trim_candidate?: string | null; market_candidate?: string | null } | null };

export async function bulkConfirm(user: SupabaseClient, svc: SupabaseClient, uid: string, reviewIds: string[]) {
  const results: { review_id: string; ok: boolean; equivalence?: string; message?: string }[] = [];
  for (const id of reviewIds) {
    let { data: r } = await user.from('reviews').select('id,status,generation_id,market_code,test_conditions').eq('id', id).maybeSingle() as { data: Row | null };
    if (!r) { results.push({ review_id: id, ok: false, message: 'review not found' }); continue; }
    if (r.status === 'EXTRACTED') { // the matcher (code only) moves it to MATCHED / NEEDS_HUMAN first
      const m = await runMatcher(svc, id);
      if (!m.ok) { results.push({ review_id: id, ok: false, message: m.message }); continue; }
      r = { ...r, status: m.status };
    }
    if (r.status !== 'MATCHED' && r.status !== 'NEEDS_HUMAN') { results.push({ review_id: id, ok: false, message: `review is ${r.status}` }); continue; }
    if (!r.generation_id) { results.push({ review_id: id, ok: false, message: 'generation unknown' }); continue; }
    const { data: kr } = await svc.from('trims').select('id,name').eq('generation_id', r.generation_id).eq('market_code', 'KR').eq('active', true);
    const tc = r.test_conditions ?? {};
    const plan = planBulk({ id, market: r.market_code ?? tc.market_candidate ?? null, candidate: tc.reviewed_trim_candidate ?? null }, (kr ?? []) as { id: string; name: string }[]);
    if ('error' in plan) { results.push({ review_id: id, ok: false, message: plan.error }); continue; }
    const market = (r.market_code ?? tc.market_candidate)!;
    const c = await confirmMapping(user, svc, uid, {
      review_id: id, kr_trim_id: plan.kr_trim_id, equivalence: plan.equivalence, delta_notes: plan.delta_notes, dimensions: plan.dimensions,
      ...(plan.equivalence === 'SAME' ? { review_trim_id: plan.kr_trim_id } : { review_trim: { name: plan.review_trim_name, market_code: market } }),
    });
    results.push(c.ok ? { review_id: id, ok: true, equivalence: plan.equivalence } : { review_id: id, ok: false, message: `${c.code}: ${c.message}` });
  }
  return results;
}
