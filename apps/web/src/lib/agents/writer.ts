// Writer (T9.1): APPROVED claims + consensus + KR trims -> WriterOutput. Input is built from the *_preview views
// (the generation is not public yet) with the service client. 05 §5: CONFLICT claims and unverified FACT claims are
// left out of the input, so the Writer cannot cite them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { WriterOutput } from '@carlens/schemas';
import { validateCitations, type CitationIssue } from '@carlens/schemas/citations';
import { callAgent } from './client';
import type { LlmCall } from './llm';

export type WriterClaim = { id: string; generation: string; dimension: string; polarity: string | null; claim_type: string; paraphrase_ko: string; reviewed_trim: string | null; mapping: string | null };
export type WriterInput = {
  page_type: string;
  generations: { slug: string; code: string; name: string }[];
  kr_trims: { id: string; generation: string; name: string; price: number | null }[];
  consensus: { generation: string; dimension: string; scope: string; review_count: number; pos: number; neu: number; neg: number; grade: string | null; disagreement_index: number | null }[];
  claims: WriterClaim[];
  trim_deltas: { generation: string; review_trim: string; review_market: string; kr_trim: string; equivalence: string; delta_notes: string | null }[];
};

export async function buildWriterInput(svc: SupabaseClient, pageType: string, generationIds: string[]): Promise<WriterInput> {
  const { data: gens } = await svc.from('v_vehicle_hub_preview').select('generation_id,generation_slug,generation_code,brand_name,brand_name_ko,model_name,model_name_ko,kr_trims').in('generation_id', generationIds);
  const g = (gens ?? []) as { generation_id: string; generation_slug: string; generation_code: string; brand_name: string; brand_name_ko: string | null; model_name: string; model_name_ko: string | null; kr_trims: { trim_id: string; name: string; price: number | null }[] }[];
  const slugs = g.map((x) => x.generation_slug);
  const [{ data: cons }, { data: claims }, { data: deltas }] = await Promise.all([
    svc.from('v_consensus_latest_preview').select('generation_slug,dimension,scope,review_count,pos,neu,neg,grade,disagreement_index').in('generation_slug', slugs),
    svc.from('v_claim_public_preview').select('claim_id,generation_slug,dimension,polarity,claim_type,paraphrase_ko,reviewed_trim_name,mapping_equivalence').in('generation_slug', slugs),
    svc.from('v_trim_deltas_preview').select('generation_slug,review_trim_name,review_market_code,kr_trim_name,equivalence,delta_notes').in('generation_slug', slugs),
  ]);
  // FACT claims only when the latest verification is VERIFIED (05 §5)
  const all = [...new Map(((claims ?? []) as { claim_id: string; generation_slug: string; dimension: string; polarity: string | null; claim_type: string; paraphrase_ko: string; reviewed_trim_name: string | null; mapping_equivalence: string | null }[]).map((c) => [c.claim_id, c])).values()];
  const factIds = all.filter((c) => c.claim_type === 'FACT').map((c) => c.claim_id);
  const verified = new Set<string>();
  if (factIds.length) {
    const { data: v } = await svc.from('claim_verifications').select('claim_id,result,verified_at').in('claim_id', factIds).order('verified_at', { ascending: false });
    const latest = new Map<string, string>();
    for (const r of (v ?? []) as { claim_id: string; result: string }[]) if (!latest.has(r.claim_id)) latest.set(r.claim_id, r.result);
    for (const [id, res] of latest) if (res === 'VERIFIED') verified.add(id);
  }
  return {
    page_type: pageType,
    generations: g.map((x) => ({ slug: x.generation_slug, code: x.generation_code, name: `${x.brand_name_ko ?? x.brand_name} ${x.model_name_ko ?? x.model_name}` })),
    kr_trims: g.flatMap((x) => x.kr_trims.map((t) => ({ id: t.trim_id, generation: x.generation_slug, name: t.name, price: t.price }))),
    consensus: ((cons ?? []) as { generation_slug: string; dimension: string; scope: string; review_count: number; pos: number; neu: number; neg: number; grade: string | null; disagreement_index: number | null }[])
      .map((c) => ({ generation: c.generation_slug, dimension: c.dimension, scope: c.scope, review_count: c.review_count, pos: c.pos, neu: c.neu, neg: c.neg, grade: c.grade, disagreement_index: c.disagreement_index })),
    claims: all.filter((c) => c.claim_type !== 'FACT' || verified.has(c.claim_id)).sort((a, b) => a.claim_id.localeCompare(b.claim_id))
      .map((c) => ({ id: c.claim_id, generation: c.generation_slug, dimension: c.dimension, polarity: c.polarity, claim_type: c.claim_type, paraphrase_ko: c.paraphrase_ko, reviewed_trim: c.reviewed_trim_name, mapping: c.mapping_equivalence })),
    trim_deltas: ((deltas ?? []) as { generation_slug: string; review_trim_name: string; review_market_code: string; kr_trim_name: string; equivalence: string; delta_notes: string | null }[])
      .map((d) => ({ generation: d.generation_slug, review_trim: d.review_trim_name, review_market: d.review_market_code, kr_trim: d.kr_trim_name, equivalence: d.equivalence, delta_notes: d.delta_notes })),
  };
}

export type WriteResult =
  | { ok: true; sections: WriterOutput['sections']; runId: string }
  | { ok: false; status: number; code: string; message: string; issues?: CitationIssue[] };

// Calls the Writer (bounded retries, workflow_runs) and checks citations; nothing is stored here.
export async function runWriter(svc: SupabaseClient, llm: LlmCall, contentId: string, input: WriterInput, requestedBy: string | null): Promise<WriteResult> {
  if (!input.claims.length) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: 'no approved claims to write from' };
  const r = await callAgent({ svc, llm, agent: 'writer', job: 'WRITE', sourceId: contentId, entityType: 'content', input: JSON.stringify(input), schema: WriterOutput, maxTokens: 8192, requestedBy });
  if (!r.ok) return { ok: false, status: r.reason === 'LLM_ERROR' ? 502 : 422, code: r.reason === 'LLM_ERROR' ? 'LLM_ERROR' : 'VALIDATION_FAILED', message: r.detail };
  const sections = r.value.sections;
  const issues = validateCitations(sections, { claimIds: input.claims.map((c) => c.id), trimIds: input.kr_trims.map((t) => t.id) });
  // 05 §3: a cited claim from a non-SAME (or unmapped) review needs the kr_delta section
  const byId = new Map(input.claims.map((c) => [c.id, c]));
  const nonSame = sections.flatMap((s) => s.claim_ids).some((id) => byId.get(id) && byId.get(id)!.mapping !== 'SAME');
  if (nonSame && !sections.some((s) => s.section_key === 'kr_delta')) issues.push({ section_key: 'kr_delta', code: 'UNCITED', detail: 'claims from non-SAME trims are used but the kr_delta section is missing' });
  if (issues.length) {
    await svc.from('workflow_runs').insert({ job_type: 'WRITE_VALIDATE', entity_type: 'content', entity_id: contentId, actor_type: 'SYSTEM', status: 'FAILED', ended_at: new Date().toISOString(), error: `${issues.length} citation/lint issues`, metrics: { issues: issues.slice(0, 20), run_id: r.runId } });
    return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: `${issues.length} sentences failed the citation/lint check`, issues };
  }
  return { ok: true, sections, runId: r.runId };
}
