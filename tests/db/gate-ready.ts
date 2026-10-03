// SYNTHETIC data that passes check_publish_gate (02 §5) for one isolated generation, built through the app's own
// services (claims approved by an editor, reviews MAPPED by an editor, FACT verified, KR trims verified), plus a
// deterministic Writer that cites the claims it is given. No network, no real vehicle data.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LlmCall } from '../../apps/web/src/lib/agents/llm';
import type { WriterInput } from '../../apps/web/src/lib/agents/writer';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { confirmMapping } from '../../apps/web/src/lib/mappings/service';
import { verifyClaim, markVerified } from '../../apps/web/src/lib/vehicles/service';
import { transition } from '../../apps/web/src/lib/db/transition';
import { ALL_DIMENSIONS } from '../../apps/web/src/lib/agents/matcher';
import { recomputeGeneration } from '../../packages/consensus/src/recompute';

type Editor = { client: SupabaseClient; uid: string };
const allApplicable = Object.fromEntries(ALL_DIMENSIONS.map((d) => [d, 'APPLICABLE']));
const POL = ['POS', 'POS', 'NEU', 'NEG'] as const;

async function one<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error || data === null) throw new Error(error?.message ?? 'no row');
  return data;
}

// 8 sources (distinct publishers, US + KR), each with one review MAPPED (SAME to a verified KR trim) and 3 approved
// opinion claims; one verified FACT claim. Returns ids for the tests.
export async function gateReadyGeneration(svc: SupabaseClient, editor: Editor, tag: string): Promise<{ generationId: string; slug: string; brandSlug: string; modelSlug: string; krTrimId: string; claimIds: string[] }> {
  const b = await one(svc.from('brands').insert({ name: `SYNTHETIC Brand ${tag}`, name_ko: 'SYNTHETIC 브랜드', slug: `syn-brand-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const v = await one(svc.from('vehicles').insert({ brand_id: b.id, model_name: `SYNTHETIC Model ${tag}`, model_name_ko: 'SYNTHETIC 모델', slug: `syn-model-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const g = await one(svc.from('generations').insert({ vehicle_id: v.id, code: `SX${tag.slice(-4).toUpperCase()}`, slug: `syn-gen-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const official = await one(svc.from('sources').insert({ source_type: 'OFFICIAL', canonical_url: `https://price-list.fixture.invalid/${tag}`, url_hash: `gate-official-${tag}`, ingestion_method: 'MANUAL_NOTE', rights_status: 'LINK_ONLY', country_code: 'KR' }).select('id').single()) as { id: string };
  const kr = await one(svc.from('trims').insert({ generation_id: g.id, market_code: 'KR', name: 'SYNTHETIC KR Trim', active: true, official_source_id: official.id }).select('id').single()) as { id: string };
  await markVerified(editor.client, editor.uid, kr.id);
  const claimIds: string[] = [];
  for (let i = 0; i < 8; i++) {
    const src = await one(svc.from('sources').insert({ source_type: 'ARTICLE', canonical_url: `https://review.fixture.invalid/${tag}/${i}`, url_hash: `gate-${tag}-${i}`, ingestion_method: 'MANUAL_TEXT', rights_status: 'LINK_ONLY', publisher: `SYNTHETIC Journal ${i}`, country_code: i % 2 ? 'KR' : 'US' }).select('id').single()) as { id: string };
    const rv = await one(svc.from('reviews').insert({ source_id: src.id, generation_id: g.id, market_code: i % 2 ? 'KR' : 'US' }).select('id').single()) as { id: string };
    const dims: [string, string, string][] = [['RIDE', POL[i % 4]!, 'OPINION'], ['NVH', 'POS', 'OPINION'], ['INFOTAINMENT', i < 6 ? 'NEG' : 'NEU', 'OPINION']];
    if (i === 0) dims.push(['VALUE', 'NEU', 'FACT']);
    for (const [d, p, t] of dims) {
      const c = await one(svc.from('claims').insert({ review_id: rv.id, dimension: d, polarity: t === 'FACT' ? null : p, intensity: 2, claim_type: t, paraphrase_ko: `SYNTHETIC 리뷰어 ${i}는 ${d}를 ${p === 'POS' ? '좋게' : p === 'NEG' ? '아쉽게' : '보통으로'} 평가한다.` }).select('id').single()) as { id: string };
      await svc.from('claim_evidence').insert({ claim_id: c.id, source_id: src.id, locator_type: 'PARAGRAPH', locator_value: '1' });
      const ok = await decideClaim(editor.client, svc, editor.uid, c.id, 'APPROVED', null);
      if (!ok.ok) throw new Error(JSON.stringify(ok));
      if (t === 'FACT') { const vr = await verifyClaim(editor.client, editor.uid, c.id, { result: 'VERIFIED', method: 'OEM_DOC', evidence_source_id: official.id }); if (!vr.ok) throw new Error(JSON.stringify(vr)); }
      claimIds.push(c.id);
    }
    await transition(svc, svc, { entityType: 'review', entityId: rv.id, toState: 'NEEDS_HUMAN', actor: 'SERVICE_AGENT', note: 'SYNTHETIC setup' });
    const m = await confirmMapping(editor.client, svc, editor.uid, { review_id: rv.id, review_trim_id: kr.id, kr_trim_id: kr.id, equivalence: 'SAME', dimensions: allApplicable });
    if (!m.ok) throw new Error(JSON.stringify(m));
  }
  await recomputeGeneration(svc, g.id, new Date().toISOString());
  return { generationId: g.id, slug: g.slug, brandSlug: b.slug, modelSlug: v.slug, krTrimId: kr.id, claimIds };
}

const LABEL: Record<string, string> = { RIDE: '승차감', NVH: '정숙성', INFOTAINMENT: '인포테인먼트', VALUE: '가성비', HANDLING: '핸들링', POWERTRAIN: '파워트레인', INTERIOR_QUALITY: '실내 품질', EFFICIENCY: '연비·효율', SECOND_ROW: '2열 공간', CARGO: '적재 공간' };
const KEY: Record<string, string> = { RIDE: 'ride_consensus', NVH: 'nvh_consensus', INFOTAINMENT: 'infotainment_consensus', VALUE: 'value_consensus', HANDLING: 'handling_consensus', POWERTRAIN: 'powertrain_consensus', INTERIOR_QUALITY: 'interior_consensus' };

// Deterministic "Writer": one sentence per dimension from the GLOBAL counts, citing that dimension's claims.
export function syntheticWriterOutput(input: WriterInput): { sections: { section_key: string; text: string; claim_ids: string[]; trim_ids: string[] }[] } {
  const sections: { section_key: string; text: string; claim_ids: string[]; trim_ids: string[] }[] = [];
  const byDim = new Map<string, string[]>();
  for (const c of input.claims) byDim.set(c.dimension, [...(byDim.get(c.dimension) ?? []), c.id]);
  sections.push({ section_key: 'summary', text: `SYNTHETIC 요약: 승인된 근거 ${input.claims.length}개를 항목별로 정리했다.`, claim_ids: input.claims.slice(0, 3).map((c) => c.id), trim_ids: [] });
  for (const [d, ids] of byDim) {
    const key = KEY[d];
    if (!key || sections.some((s) => s.section_key === key)) continue;
    const r = input.consensus.find((c) => c.dimension === d && c.scope === 'GLOBAL');
    const text = r && r.review_count >= 3 ? `리뷰 ${r.review_count}편 중 ${r.pos}편이 ${LABEL[d]}을 긍정적으로, ${r.neg}편이 부정적으로 평가한다.` : `${LABEL[d]}은 데이터 부족(리뷰 ${r?.review_count ?? 0}편)이다.`;
    sections.push({ section_key: key, text, claim_ids: ids.slice(0, 5), trim_ids: [] });
  }
  if (input.claims.some((c) => c.mapping !== 'SAME')) sections.push({ section_key: 'kr_delta', text: 'SYNTHETIC: 일부 리뷰 차량은 한국 판매 트림과 사양이 다르다.', claim_ids: input.claims.filter((c) => c.mapping !== 'SAME').slice(0, 3).map((c) => c.id), trim_ids: input.kr_trims.slice(0, 1).map((t) => t.id) });
  return { sections };
}

// LlmCall that answers the Writer prompt with syntheticWriterOutput; `mutate` can break the output on purpose
export function writerLlm(mutate?: (o: ReturnType<typeof syntheticWriterOutput>) => unknown): LlmCall {
  return async (req) => {
    const input = JSON.parse(req.user) as WriterInput;
    const out = mutate ? mutate(syntheticWriterOutput(input)) : syntheticWriterOutput(input);
    const text = JSON.stringify(out);
    return { text, inputTokens: Math.ceil(req.user.length / 4), outputTokens: Math.ceil(text.length / 4) };
  };
}
