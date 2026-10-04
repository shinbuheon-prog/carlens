// Session 4 acceptance (fixed-response mock, no network):
//   4 synthetic reviews -> claims, every claim has ≥1 claim_evidence, source EXTRACTED via transition()
//   release test 14: call cap -> no call, review NEEDS_HUMAN; retries ≤ MAX_RETRIES then NEEDS_HUMAN
//   KR dimensions rejected by Zod; edit / approve / reject reflected in the DB with before/after audit rows
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { fixtures, ingestFixture, mockLlm, RESPONSES } from './synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { editClaim, decideClaim } from '../../apps/web/src/lib/claims/service';
import { AGENT_LIMITS } from '../../config/agents';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  svc = service();
  editor = await signedIn('s4-editor', 'EDITOR');
});

async function runs(sourceId: string) {
  const { data } = await svc.from('workflow_runs').select('job_type,status,model_id,prompt_version,input_tokens,output_tokens,latency_ms,cost_usd,error').eq('entity_id', sourceId).in('job_type', ['ENTITY_PARSE', 'EXTRACT']).order('started_at');
  return data ?? [];
}

describe('extract: 4 synthetic reviews (mock LLM)', () => {
  it('creates claims with evidence for each review and moves each source to EXTRACTED', async () => {
    for (const f of fixtures()) {
      const sourceId = await ingestFixture(editor, svc, f, `${tag}-ok`);
      const llm = mockLlm();
      const r = await extractSource(svc, llm, sourceId, editor.uid);
      const expected = (RESPONSES[f.id]!.extract as { claims: unknown[] }).claims.length;
      expect(r, f.id).toMatchObject({ ok: true, status: 'EXTRACTED', claims: expected, dropped: 0, needs_human: false });
      expect(llm.calls.map((c) => c.agent)).toEqual(['entity', 'extract']);
      const { data: s } = await svc.from('sources').select('status').eq('id', sourceId).single();
      expect(s!.status).toBe('EXTRACTED');
      const { data: review } = await svc.from('reviews').select('id,status,summary,test_conditions,generations(slug)').eq('source_id', sourceId).single();
      expect(review!.status).toBe('EXTRACTED');
      expect((review!.generations as unknown as { slug: string }).slug).toBe(f.fm.generation_slug);
      expect((review!.test_conditions as Record<string, unknown>).reviewed_trim_candidate).toBe(f.fm.reviewed_trim);
      const { data: claims } = await svc.from('claims').select('id,status,agent_run_id,claim_evidence(locator_type,locator_value,source_id)').eq('review_id', review!.id);
      expect(claims).toHaveLength(expected);
      for (const c of claims!) {
        expect(c.status).toBe('EXTRACTED');
        expect(c.agent_run_id).toBeTruthy();
        expect((c.claim_evidence as unknown[]).length).toBeGreaterThanOrEqual(1);
      }
      const rr = await runs(sourceId);
      expect(rr.map((x) => x.job_type)).toEqual(['ENTITY_PARSE', 'EXTRACT']);
      for (const x of rr) {
        expect(x).toMatchObject({ status: 'SUCCEEDED', model_id: 'claude-sonnet-5-5' });
        expect(x.prompt_version).toMatch(/^(entity_parser|extractor)@1\.\d+\.\d+$/); // extractor 1.1.0: S14 video notes
        expect(x.input_tokens).toBeGreaterThan(0);
        expect(Number(x.cost_usd)).toBeGreaterThan(0);
        expect(x.latency_ms).not.toBeNull();
      }
    }
  });

  it('extracting the same source twice is refused', async () => {
    const f = fixtures()[0]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-twice`);
    await extractSource(svc, mockLlm(), sourceId, editor.uid);
    expect(await extractSource(svc, mockLlm(), sourceId, editor.uid)).toMatchObject({ ok: false, status: 409 });
  });
});

describe('release test 14: bounded agent calls', () => {
  it('at the per-source cap no call is made and the review goes NEEDS_HUMAN', async () => {
    const f = fixtures()[1]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-cap`);
    // earlier calls on this source fill the cap
    await svc.from('workflow_runs').insert(Array.from({ length: AGENT_LIMITS.MAX_AGENT_CALLS_PER_SOURCE }, () => ({
      job_type: 'EXTRACT', entity_type: 'source', entity_id: sourceId, actor_type: 'SERVICE_AGENT', status: 'FAILED', cost_usd: 0, error: 'SYNTHETIC earlier call',
    })));
    const llm = mockLlm();
    const r = await extractSource(svc, llm, sourceId, editor.uid);
    expect(r).toMatchObject({ ok: true, status: 'NEEDS_HUMAN' });
    expect((r as { reason: string }).reason).toMatch(/CALL_CAP/);
    expect(llm.calls).toHaveLength(0);
    const { data: review } = await svc.from('reviews').select('status').eq('source_id', sourceId).single();
    expect(review!.status).toBe('NEEDS_HUMAN');
    const { data: s } = await svc.from('sources').select('status').eq('id', sourceId).single();
    expect(s!.status).toBe('INGESTED');
  });

  it('invalid output is retried at most MAX_RETRIES times, each attempt logged, then NEEDS_HUMAN; no claims written', async () => {
    const f = fixtures()[2]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-retry`);
    const llm = mockLlm((agent) => (agent === 'extract' ? 'not json at all' : undefined));
    const r = await extractSource(svc, llm, sourceId, editor.uid);
    expect(r).toMatchObject({ ok: true, status: 'NEEDS_HUMAN' });
    expect((r as { reason: string }).reason).toMatch(/RETRIES_EXHAUSTED/);
    expect(llm.calls.filter((c) => c.agent === 'extract')).toHaveLength(AGENT_LIMITS.MAX_RETRIES + 1);
    const rr = await runs(sourceId);
    expect(rr.filter((x) => x.job_type === 'EXTRACT' && x.status === 'FAILED')).toHaveLength(AGENT_LIMITS.MAX_RETRIES + 1);
    const { data: review } = await svc.from('reviews').select('id,status').eq('source_id', sourceId).single();
    expect(review!.status).toBe('NEEDS_HUMAN');
    const { count } = await svc.from('claims').select('id', { count: 'exact', head: true }).eq('review_id', review!.id);
    expect(count).toBe(0);
  });

  it('a KR dimension in the model output is rejected by Zod (never stored)', async () => {
    const f = fixtures()[3]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-kr`);
    const bad = JSON.parse(JSON.stringify(RESPONSES[f.id]!.extract)) as { claims: { dimension: string }[] };
    bad.claims[0]!.dimension = 'AS_NETWORK';
    const llm = mockLlm((agent) => (agent === 'extract' ? JSON.stringify(bad) : undefined));
    const r = await extractSource(svc, llm, sourceId, editor.uid);
    expect(r).toMatchObject({ ok: true, status: 'NEEDS_HUMAN' });
    const rr = await runs(sourceId);
    expect(rr.find((x) => x.job_type === 'EXTRACT')!.error).toMatch(/VALIDATION_FAILED: claims\.0\.dimension/);
  });

  it('an unknown model ID is logged with cost_usd null ("단가 미등록")', async () => {
    const f = fixtures()[0]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-price`);
    process.env.LLM_MODEL_EXTRACT = 'model-not-in-pricing-table';
    try { await extractSource(svc, mockLlm(), sourceId, editor.uid); } finally { process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5'; }
    const { data } = await svc.from('workflow_runs').select('cost_usd,metrics').eq('entity_id', sourceId).eq('job_type', 'EXTRACT').single();
    expect(data!.cost_usd).toBeNull();
    expect((data!.metrics as { pricing?: string }).pricing).toBe('단가 미등록');
  });
});

describe('claim review (editor, HUMAN)', () => {
  it('edit, approve and reject are reflected in the DB; edits write before/after rows; approved claims are immutable', async () => {
    const f = fixtures()[0]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-review`);
    await extractSource(svc, mockLlm(), sourceId, editor.uid);
    const { data: review } = await svc.from('reviews').select('id').eq('source_id', sourceId).single();
    const { data: claims } = await svc.from('claims').select('id,paraphrase_ko').eq('review_id', review!.id).order('created_at');
    const [a, b] = claims!;

    expect(await editClaim(editor.client, svc, editor.uid, a!.id, { paraphrase_ko: 'SYNTHETIC 편집: 리뷰어는 승차감이 차분하다고 평가한다.', intensity: 2 })).toEqual({ ok: true });
    const { data: edited } = await svc.from('claims').select('paraphrase_ko,intensity,reviewed_by').eq('id', a!.id).single();
    expect(edited).toEqual({ paraphrase_ko: 'SYNTHETIC 편집: 리뷰어는 승차감이 차분하다고 평가한다.', intensity: 2, reviewed_by: editor.uid });
    const { data: audit } = await svc.from('workflow_runs').select('actor_type,actor_user_id,metrics').eq('entity_id', a!.id).eq('job_type', 'CLAIM_EDIT').single();
    expect(audit!.actor_type).toBe('HUMAN');
    expect((audit!.metrics as { before: { paraphrase_ko: string } }).before.paraphrase_ko).toBe(a!.paraphrase_ko);

    expect(await editClaim(editor.client, svc, editor.uid, a!.id, { dimension: 'RESIDUAL' })).toMatchObject({ ok: false, status: 422 });
    expect(await decideClaim(editor.client, svc, editor.uid, a!.id, 'APPROVED', null)).toEqual({ ok: true, status: 'APPROVED' });
    expect(await editClaim(editor.client, svc, editor.uid, a!.id, { intensity: 3 })).toMatchObject({ ok: false, code: 'CLAIM_IMMUTABLE' });

    expect(await decideClaim(editor.client, svc, editor.uid, b!.id, 'REJECTED', '')).toMatchObject({ ok: false, status: 422 });
    expect(await decideClaim(editor.client, svc, editor.uid, b!.id, 'REJECTED', 'SYNTHETIC 원문과 다름')).toEqual({ ok: true, status: 'REJECTED' });
    const { data: after } = await svc.from('claims').select('id,status,rejected_reason').in('id', [a!.id, b!.id]).order('id');
    expect(Object.fromEntries(after!.map((c) => [c.id, [c.status, c.rejected_reason]]))).toEqual({ [a!.id]: ['APPROVED', null], [b!.id]: ['REJECTED', 'SYNTHETIC 원문과 다름'] });
  });

  it('the service client cannot approve a claim (HUMAN only) and the refusal is logged', async () => {
    const f = fixtures()[1]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-svcapprove`);
    await extractSource(svc, mockLlm(), sourceId, editor.uid);
    const { data: review } = await svc.from('reviews').select('id').eq('source_id', sourceId).single();
    const { data: c } = await svc.from('claims').select('id').eq('review_id', review!.id).limit(1).single();
    const { transition } = await import('../../apps/web/src/lib/db/transition');
    expect(await transition(svc, svc, { entityType: 'claim', entityId: c!.id, toState: 'APPROVED', actor: 'SERVICE_AGENT' })).toMatchObject({ ok: false, code: 'HUMAN_APPROVAL_REQUIRED' });
    const { count } = await svc.from('workflow_runs').select('id', { count: 'exact', head: true }).eq('entity_id', c!.id).eq('status', 'DENIED');
    expect(count).toBe(1);
  });
});
