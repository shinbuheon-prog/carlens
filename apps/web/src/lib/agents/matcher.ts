// Matcher (T5.3, D-12): code only, no LLM call. reviewed_trim_candidate ↔ KR trims of the review's generation.
// Score: trim names normalized (case, spaces, hyphens), the model token (520i, e200, …) must match, then drivetrain
// (xDrive / 4MATIC) and package words (M Sport / AMG Line / Exclusive / Avantgarde …) raise or split the score.
// Several KR trims with the same best score share it (confidence / ties). < MATCH_CONFIDENCE_THRESHOLD -> NEEDS_HUMAN.
// KR reviews with a confident match get a PROPOSED SAME self-mapping (all 14 axes APPLICABLE, D-15); a person confirms it.
import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENT_LIMITS } from '../../../../../config/agents';
import { transition } from '../db/transition';

export const ALL_DIMENSIONS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE', 'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT'] as const;

const PACKAGES: [RegExp, string][] = [[/m\s*sport|m\s*스포츠/i, 'msport'], [/amg\s*line/i, 'amgline'], [/exclusive/i, 'exclusive'], [/avantgarde/i, 'avantgarde'], [/pro\b|프로/i, 'pro'], [/luxury|럭셔리/i, 'luxury']];

export type TrimKey = { model: string | null; awd: boolean; packages: string[] };
export function trimKey(name: string): TrimKey {
  const s = name.toLowerCase();
  // "520i", "530e", "E 200", "E 450": optional letter, three digits, optional letter, as its own word
  const m = s.replace(/-/g, ' ').match(/(?:^|\s)([a-z]?)\s?(\d{3})([a-z]?)(?=\s|$)/);
  const model = m ? `${m[1]}${m[2]}${m[3]}` : null;
  return { model, awd: /xdrive|4matic|awd|quattro/.test(s.replace(/\s+/g, '')), packages: PACKAGES.filter(([re]) => re.test(name)).map(([, k]) => k).sort() };
}

export function score(candidate: string, kr: string): number {
  const a = trimKey(candidate), b = trimKey(kr);
  if (!a.model || a.model !== b.model) return 0;
  let s = 0.6;
  if (a.awd === b.awd) s += 0.2;
  if (a.packages.join() === b.packages.join()) s += 0.2;
  else if (a.packages.length === 0) s += 0.1; // the reviewer did not name a package
  return Math.round(s * 1000) / 1000;
}

export type MatchCandidate = { kr_trim_id: string; name: string; score: number };
export function rankCandidates(candidate: string | null, kr: { id: string; name: string }[]): { best: MatchCandidate | null; confidence: number; candidates: MatchCandidate[] } {
  if (!candidate) return { best: null, confidence: 0, candidates: [] };
  const all = kr.map((t) => ({ kr_trim_id: t.id, name: t.name, score: score(candidate, t.name) })).filter((c) => c.score > 0).sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
  const top = all[0];
  if (!top) return { best: null, confidence: 0, candidates: [] };
  const ties = all.filter((c) => c.score === top.score).length;
  return { best: top, confidence: Math.round((top.score / ties) * 1000) / 1000, candidates: all };
}

export type MatchOutcome = { ok: true; status: 'MATCHED' | 'NEEDS_HUMAN'; confidence: number; best: MatchCandidate | null; candidates: MatchCandidate[]; self_mapping_id: string | null; reason: string | null } | { ok: false; status: number; code: string; message: string };

export async function runMatcher(svc: SupabaseClient, reviewId: string): Promise<MatchOutcome> {
  const { data: r } = await svc.from('reviews').select('id,status,generation_id,market_code,test_conditions,sources(country_code)').eq('id', reviewId).maybeSingle();
  if (!r) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'review not found' };
  if (r.status !== 'EXTRACTED') return { ok: false, status: 409, code: 'TRANSITION_NOT_ALLOWED', message: `match needs review status EXTRACTED (now ${r.status})` };
  const tc = (r.test_conditions ?? {}) as { reviewed_trim_candidate?: string | null; market_candidate?: string | null };
  const market = (r.market_code as string | null) ?? tc.market_candidate ?? null;
  const started = Date.now();
  let reason: string | null = null;
  let ranked: ReturnType<typeof rankCandidates> = { best: null, confidence: 0, candidates: [] };
  if (!r.generation_id) reason = 'generation unknown';
  else {
    const { data: kr } = await svc.from('trims').select('id,name').eq('generation_id', r.generation_id).eq('market_code', 'KR').eq('active', true);
    ranked = rankCandidates(tc.reviewed_trim_candidate ?? null, (kr ?? []) as { id: string; name: string }[]);
    if (!tc.reviewed_trim_candidate) reason = 'no reviewed trim in the review';
    else if (!ranked.best) reason = `no KR trim matches "${tc.reviewed_trim_candidate}"`;
    else if (ranked.confidence < AGENT_LIMITS.MATCH_CONFIDENCE_THRESHOLD) reason = `confidence ${ranked.confidence} < ${AGENT_LIMITS.MATCH_CONFIDENCE_THRESHOLD}`;
  }
  const status = reason ? 'NEEDS_HUMAN' : 'MATCHED';

  // KR review + confident match -> PROPOSED SAME self-mapping (unless a CONFIRMED one already exists for that trim)
  let selfMappingId: string | null = null;
  if (!reason && market === 'KR' && ranked.best) {
    const krTrim = ranked.best.kr_trim_id;
    await svc.from('reviews').update({ reviewed_trim_id: krTrim }).eq('id', reviewId);
    const { data: existing } = await svc.from('trim_mappings').select('id,status').eq('review_trim_id', krTrim).eq('kr_trim_id', krTrim).in('status', ['PROPOSED', 'CONFIRMED']).limit(1).maybeSingle();
    if (existing) selfMappingId = existing.id as string;
    else {
      const { data: m } = await svc.from('trim_mappings').insert({ review_trim_id: krTrim, kr_trim_id: krTrim, equivalence: 'SAME', confidence: ranked.confidence, status: 'PROPOSED' }).select('id').single();
      selfMappingId = (m?.id as string | undefined) ?? null;
      if (selfMappingId) await svc.from('trim_mapping_dimensions').insert(ALL_DIMENSIONS.map((d) => ({ mapping_id: selfMappingId, dimension: d, applicability: 'APPLICABLE', reason: 'KR self-mapping (SAME)' })));
    }
  }
  await svc.from('workflow_runs').insert({
    job_type: 'MATCH', entity_type: 'review', entity_id: reviewId, actor_type: 'SERVICE_AGENT', status: 'SUCCEEDED', latency_ms: Date.now() - started, ended_at: new Date().toISOString(),
    metrics: { candidate: tc.reviewed_trim_candidate ?? null, market, confidence: ranked.confidence, candidates: ranked.candidates.slice(0, 5), self_mapping_id: selfMappingId, reason },
  });
  const t = await transition(svc, svc, { entityType: 'review', entityId: reviewId, toState: status, actor: 'SERVICE_AGENT', note: reason ?? `match ${ranked.best?.name} ${ranked.confidence}` });
  if (!t.ok) return { ok: false, status: 409, code: t.code, message: t.detail ?? t.code };
  return { ok: true, status, confidence: ranked.confidence, best: ranked.best, candidates: ranked.candidates, self_mapping_id: selfMappingId, reason };
}
