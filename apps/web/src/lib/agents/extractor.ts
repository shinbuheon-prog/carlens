// Entity Parser + Extractor for one INGESTED source (Session 4). Runs as SERVICE_AGENT on the service client.
//   1. read the stored paragraphs (source-raw snapshot)
//   2. chunks > 3 -> NEEDS_HUMAN without any call (D-13)
//   3. Entity Parser (1 call) -> review.generation_id when the code matches; confidence < threshold -> NEEDS_HUMAN
//   4. Extractor per chunk (≤3, retries ≤2, all inside the per-source cap) -> claims + claim_evidence (≥1 each)
//   5. source INGESTED -> EXTRACTED (transition, SERVICE_AGENT). Any failure leaves claims unwritten and the review NEEDS_HUMAN.
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EntityParserOutput, ExtractorOutput, type ExtractorClaim } from '@carlens/schemas';
import { AGENT_LIMITS } from '../../../../../config/agents';
import { INGEST } from '../../../../../config/ingest';
import { callAgent } from './client';
import { chunkParagraphs, renderParas, type Para } from './chunks';
import type { LlmCall } from './llm';
import { transition } from '../db/transition';
import { fmtTs, timestampUrl, youtubeId } from '@carlens/schemas/video';

const MAX_EXTRACT_CHUNKS = AGENT_LIMITS.MAX_AGENT_CALLS_PER_SOURCE - 1 - 2; // parse 1 + extract ≤3 + match 2 (00 §3)

export type ExtractOutcome =
  | { ok: true; status: 'EXTRACTED'; review_id: string; claims: number; dropped: number; needs_human: boolean; note: string | null }
  | { ok: true; status: 'NEEDS_HUMAN'; review_id: string; reason: string }
  | { ok: false; status: number; code: string; message: string };

async function needsHuman(svc: SupabaseClient, reviewId: string, reason: string): Promise<ExtractOutcome> {
  const { data: r } = await svc.from('reviews').select('status').eq('id', reviewId).single();
  if (r?.status === 'EXTRACTED') {
    await transition(svc, svc, { entityType: 'review', entityId: reviewId, toState: 'NEEDS_HUMAN', actor: 'SERVICE_AGENT', note: reason.slice(0, 500) });
  }
  return { ok: true, status: 'NEEDS_HUMAN', review_id: reviewId, reason };
}

export async function extractSource(svc: SupabaseClient, llm: LlmCall, sourceId: string, requestedBy: string | null): Promise<ExtractOutcome> {
  const { data: src } = await svc.from('sources').select('id,status,canonical_url,raw_ref,raw_content_hash').eq('id', sourceId).maybeSingle();
  if (!src) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'source not found' };
  if (src.status !== 'INGESTED') return { ok: false, status: 409, code: 'TRANSITION_NOT_ALLOWED', message: `extract needs status INGESTED (now ${src.status})` };
  const { data: review } = await svc.from('reviews').select('id,status,generation_id').eq('source_id', sourceId).order('id').limit(1).maybeSingle();
  if (!review) return { ok: false, status: 409, code: 'VALIDATION_FAILED', message: 'no review row for this source (ingest first)' };
  const { count: existing } = await svc.from('claims').select('id', { count: 'exact', head: true }).eq('review_id', review.id);
  if (existing) return { ok: false, status: 409, code: 'ALREADY_EXTRACTED', message: `${existing} claims exist for this review` };

  const file = await svc.storage.from(INGEST.RAW_BUCKET).download(String(src.raw_ref).replace(`${INGEST.RAW_BUCKET}/`, ''));
  if (file.error || !file.data) return { ok: false, status: 500, code: 'STORAGE_ERROR', message: file.error?.message ?? 'raw text missing' };
  const paras = (JSON.parse(await file.data.text()) as { paragraphs: Para[] }).paragraphs;
  const chunks = chunkParagraphs(paras);
  if (chunks.length > MAX_EXTRACT_CHUNKS) {
    return needsHuman(svc, review.id as string, `text needs ${chunks.length} chunks (> ${MAX_EXTRACT_CHUNKS}); no agent call made (D-13)`);
  }

  // 3. Entity Parser
  const parse = await callAgent({ svc, llm, agent: 'entity_parser', job: 'ENTITY_PARSE', sourceId, input: renderParas(chunks[0]!), schema: EntityParserOutput, maxTokens: 1024, requestedBy });
  if (!parse.ok) return needsHuman(svc, review.id as string, `entity_parser ${parse.reason}: ${parse.detail}`);
  const ent = parse.value;
  let generationId = review.generation_id as string | null;
  if (ent.generation_code) {
    const { data: g } = await svc.from('generations').select('id').ilike('code', ent.generation_code).maybeSingle();
    if (g && !generationId) generationId = g.id as string;
    if (g && generationId && g.id !== generationId) return needsHuman(svc, review.id as string, `entity_parser says ${ent.generation_code}, the editor chose another generation`);
  }

  // 4. Extractor per chunk
  const claims: { c: ExtractorClaim; runId: string }[] = [];
  let summary = '';
  let testConditions: Record<string, unknown> = {};
  let trimCandidate: string | null = ent.reviewed_trim;
  for (let i = 0; i < chunks.length; i++) {
    const ex = await callAgent({ svc, llm, agent: 'extractor', job: 'EXTRACT', sourceId, input: renderParas(chunks[i]!), schema: ExtractorOutput, maxTokens: 8192, requestedBy, chunk: { index: i + 1, of: chunks.length } });
    if (!ex.ok) return needsHuman(svc, review.id as string, `extractor chunk ${i + 1}/${chunks.length} ${ex.reason}: ${ex.detail}`);
    if (ex.value.review.summary === 'NOT_A_REVIEW') return needsHuman(svc, review.id as string, 'extractor: NOT_A_REVIEW');
    if (i === 0) { summary = ex.value.review.summary; testConditions = ex.value.review.test_conditions; trimCandidate = trimCandidate ?? ex.value.review.reviewed_trim_candidate; }
    for (const c of ex.value.claims) claims.push({ c, runId: ex.runId });
  }

  // evidence must point at a stored paragraph; claims that do not are dropped and counted
  const known = new Set(paras.map((p) => String(p.n)));
  // S14: a video's evidence is the second of the note line the claim came from (TIMESTAMP + watch?v=ID&t=Ns);
  // the excerpt is the person's note line, never words from the video. Lines without a time keep PARAGRAPH and the
  // review goes to a person.
  const videoId = youtubeId(src.canonical_url as string);
  const byN = new Map(paras.map((p) => [String(p.n), p]));
  const asSeconds = (v: string) => { const m = v.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})/); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null; };
  const locate = (c: ExtractorClaim) => {
    // a model that answers TIMESTAMP directly: keep it only when it points at a noted time
    if (videoId && c.evidence.locator_type === 'TIMESTAMP') {
      const sec = asSeconds(c.evidence.locator_value);
      const p = sec === null ? undefined : paras.find((x) => x.t === sec);
      if (p && typeof p.t === 'number') return { locator_type: 'TIMESTAMP', locator_value: fmtTs(p.t), evidence_url: timestampUrl(videoId, p.t), excerpt: p.text.slice(0, 200) };
    }
    const p = videoId && c.evidence.locator_type === 'PARAGRAPH' ? byN.get(c.evidence.locator_value) : undefined;
    if (p && typeof p.t === 'number') return { locator_type: 'TIMESTAMP', locator_value: fmtTs(p.t), evidence_url: timestampUrl(videoId!, p.t), excerpt: p.text.slice(0, 200) };
    return { locator_type: c.evidence.locator_type, locator_value: c.evidence.locator_value, evidence_url: src.canonical_url as string, excerpt: videoId && p ? p.text.slice(0, 200) : c.original_excerpt };
  };
  const usable = claims.filter(({ c }) => c.evidence.locator_type !== 'PARAGRAPH' || known.has(c.evidence.locator_value));
  const dropped = claims.length - usable.length;
  if (!usable.length) return needsHuman(svc, review.id as string, `no usable claims (${claims.length} returned, ${dropped} with unknown paragraphs)`);

  // 5. write review fields, claims, evidence
  await svc.from('reviews').update({
    generation_id: generationId, summary, extracted_at: new Date().toISOString(),
    test_conditions: { ...testConditions, reviewed_trim_candidate: trimCandidate, market_candidate: ent.market_code, entity_confidence: ent.confidence },
  }).eq('id', review.id);
  const { data: inserted, error } = await svc.from('claims').insert(usable.map(({ c, runId }) => ({
    review_id: review.id, dimension: c.dimension, polarity: c.polarity, intensity: c.intensity, claim_type: c.claim_type,
    paraphrase_ko: c.paraphrase_ko, original_excerpt: c.original_excerpt, trim_dependent: c.trim_dependent, confidence: c.confidence, agent_run_id: runId || null,
  }))).select('id');
  if (error || !inserted) return { ok: false, status: 500, code: 'DB_ERROR', message: error?.message ?? 'claims insert failed' };
  const located = usable.map(({ c }) => locate(c));
  const ev = await svc.from('claim_evidence').insert(usable.map((_, i) => {
    const l = located[i]!;
    return {
      claim_id: inserted[i]!.id, source_id: sourceId, locator_type: l.locator_type, locator_value: l.locator_value,
      evidence_url: l.evidence_url, source_revision_hash: src.raw_content_hash, excerpt: l.excerpt,
      evidence_hash: createHash('sha256').update(`${src.raw_content_hash}|${l.locator_type}|${l.locator_value}|${l.excerpt ?? ''}`).digest('hex'),
    };
  }));
  if (ev.error) {
    await svc.from('claims').delete().in('id', inserted.map((r) => r.id));
    return { ok: false, status: 500, code: 'DB_ERROR', message: `claim_evidence: ${ev.error.message}` };
  }
  const t = await transition(svc, svc, { entityType: 'source', entityId: sourceId, toState: 'EXTRACTED', actor: 'SERVICE_AGENT', note: `${usable.length} claims` });
  if (!t.ok) return { ok: false, status: 409, code: t.code, message: t.detail ?? t.code };

  // entity confidence below the threshold: claims are kept for the editor, the review waits for a person
  let note: string | null = null;
  let human = false;
  const untimed = videoId ? located.filter((l) => l.locator_type !== 'TIMESTAMP').length : 0;
  if (ent.confidence < AGENT_LIMITS.MATCH_CONFIDENCE_THRESHOLD || !generationId || untimed) {
    note = !generationId ? 'generation unknown' : untimed ? `${untimed} claims from note lines without a video time (S14)` : `entity confidence ${ent.confidence} < ${AGENT_LIMITS.MATCH_CONFIDENCE_THRESHOLD}`;
    await needsHuman(svc, review.id as string, note);
    human = true;
  }
  return { ok: true, status: 'EXTRACTED', review_id: review.id as string, claims: usable.length, dropped, needs_human: human, note };
}
