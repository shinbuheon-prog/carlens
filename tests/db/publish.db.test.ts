// Session 9 acceptance against the DB (mock Writer, SYNTHETIC data):
//   draft with citations -> FACT_CHECK -> RIGHTS_CHECK -> REVIEW_REQUIRED -> APPROVED (ADMIN, hash) -> PUBLISHED, once
//   release test 8: uncited sentence -> 422, nothing stored
//   gate not met -> approval refused
//   release test 4: body changed after approval -> hash mismatch -> publish fails
//   release test 13: evidence removed from a used claim -> check_publish_gate false -> publish fails
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { gateReadyGeneration, writerLlm } from './gate-ready';
import { createDraft, moveContent, decideContent, publishContent, gateReport } from '../../apps/web/src/lib/content/service';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
let admin: { client: SupabaseClient; uid: string };
let A: Awaited<ReturnType<typeof gateReadyGeneration>>;
let B: Awaited<ReturnType<typeof gateReadyGeneration>>;
const tag = Date.now().toString(36);

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_WRITE = 'claude-sonnet-5-5';
  svc = service();
  editor = await signedIn('s9-editor', 'EDITOR');
  admin = await signedIn('s9-admin', 'ADMIN');
  A = await gateReadyGeneration(svc, editor, `${tag}a`);
  B = await gateReadyGeneration(svc, editor, `${tag}b`);
}, 240_000);

async function toReview(id: string) {
  for (const to of ['FACT_CHECK', 'RIGHTS_CHECK', 'REVIEW_REQUIRED']) {
    const r = await moveContent(editor.client, svc, editor.uid, id, to);
    if (!r.ok) throw new Error(`${to}: ${JSON.stringify(r)}`);
  }
}

describe('content flow to PUBLISHED', () => {
  it('draft cites claims; reviews; ADMIN approves with the hash; publish once per Idempotency-Key', async () => {
    const d = await createDraft(svc, writerLlm(), { page_type: 'VEHICLE_HUB', generations: [A.slug] }, editor.uid);
    expect(d).toMatchObject({ ok: true, status: 'DRAFT', version: 1, canonical_path: `/cars/${A.brandSlug}/${A.modelSlug}` });
    const id = (d as { content_id: string }).content_id;
    const { count: links } = await svc.from('content_claims').select('claim_id', { count: 'exact', head: true }).eq('content_id', id);
    expect(links).toBeGreaterThan(0);
    const { data: run } = await svc.from('workflow_runs').select('job_type,status,prompt_version,model_id').eq('entity_id', id).eq('job_type', 'WRITE').single();
    expect(run).toMatchObject({ status: 'SUCCEEDED', prompt_version: 'writer@1.0.0', model_id: 'claude-sonnet-5-5' });

    // the editor cannot approve; the agent cannot either
    await toReview(id);
    expect(await decideContent(editor.client, svc, editor.uid, id, 'APPROVE', null)).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    const report = await gateReport(admin.client, id);
    expect(report.pre_approval_passed).toBe(true);
    expect(report.passed).toBe(false); // approval still missing (C-03)
    const ap = await decideContent(admin.client, svc, admin.uid, id, 'APPROVE', null);
    expect(ap).toMatchObject({ ok: true, status: 'APPROVED' });

    const key = `pub-${tag}-1`;
    expect(await publishContent(editor.client, svc, editor.uid, id, key)).toMatchObject({ ok: false, status: 403 });
    expect(await publishContent(admin.client, svc, admin.uid, id, key)).toMatchObject({ ok: true, status: 'PUBLISHED', repeated: false });
    expect(await publishContent(admin.client, svc, admin.uid, id, key)).toMatchObject({ ok: true, status: 'PUBLISHED', repeated: true });
    const { data: pubs } = await svc.from('publications').select('status').eq('content_id', id);
    expect(pubs).toEqual([{ status: 'PUBLISHED' }]);
    const { data: pc } = await svc.from('v_published_contents').select('canonical_path').eq('content_id', id).single();
    expect(pc!.canonical_path).toBe(`/cars/${A.brandSlug}/${A.modelSlug}`);
  });

  it('release test 8: an uncited sentence -> 422, the body and links are not stored', async () => {
    const r = await createDraft(svc, writerLlm((o) => ({ sections: [...o.sections, { section_key: 'buyer_checklist', text: 'SYNTHETIC 근거 없는 문장이다.', claim_ids: [], trim_ids: [] }] })), { page_type: 'GLOBAL_REVIEWS', generations: [B.slug] }, editor.uid);
    expect(r).toMatchObject({ ok: false, status: 422, code: 'VALIDATION_FAILED' });
    expect(JSON.stringify((r as { details: unknown }).details)).toContain('UNCITED');
    const { data: c } = await svc.from('contents').select('id,status,body').eq('canonical_path', `/cars/${B.brandSlug}/${B.modelSlug}/global-reviews`).single();
    expect(c!.status).toBe('INGESTED');
    expect(c!.body).toEqual({ sections: [] });
    const { data: v } = await svc.from('workflow_runs').select('status').eq('entity_id', c!.id).eq('job_type', 'WRITE_VALIDATE').single();
    expect(v!.status).toBe('FAILED');
    // a lint phrase is refused the same way
    const lint = await createDraft(svc, writerLlm((o) => ({ sections: o.sections.map((s, i) => (i === 0 ? { ...s, text: '직접 타보니 승차감이 좋다.' } : s)) })), { page_type: 'GLOBAL_REVIEWS', generations: [B.slug] }, editor.uid);
    expect(JSON.stringify(lint)).toContain('LINT_PHRASE');
  });

  it('gate not met (a review left unmapped) -> the approval is refused', async () => {
    const d = await createDraft(svc, writerLlm(), { page_type: 'GLOBAL_REVIEWS', generations: [B.slug] }, editor.uid);
    const id = (d as { content_id: string }).content_id;
    await toReview(id);
    // one more review of B that is not MAPPED breaks MAPPING 100 %
    const src = await svc.from('sources').insert({ source_type: 'ARTICLE', canonical_url: `https://review.fixture.invalid/${tag}/extra`, url_hash: `gate-${tag}-extra`, ingestion_method: 'MANUAL_TEXT', rights_status: 'LINK_ONLY', publisher: 'SYNTHETIC Extra', country_code: 'US' }).select('id').single();
    await svc.from('reviews').insert({ source_id: src.data!.id, generation_id: B.generationId });
    const r = await decideContent(admin.client, svc, admin.uid, id, 'APPROVE', null);
    expect(r).toMatchObject({ ok: false, code: 'PUBLISH_GATE_FAILED' });
    expect(JSON.stringify((r as { details: unknown }).details)).toContain('REVIEW_NOT_MAPPED');
  });

  it('release test 4: the body changes after approval -> hash mismatch -> publish fails, content stays APPROVED', async () => {
    const d = await createDraft(svc, writerLlm(), { page_type: 'GLOBAL_REVIEWS', generations: [A.slug] }, editor.uid);
    const id = (d as { content_id: string }).content_id;
    await toReview(id);
    expect(await decideContent(admin.client, svc, admin.uid, id, 'APPROVE', null)).toMatchObject({ ok: true });
    const { data: c } = await svc.from('contents').select('body').eq('id', id).single();
    const body = c!.body as { sections: { text: string }[] };
    body.sections[0]!.text = `${body.sections[0]!.text} SYNTHETIC 승인 후 수정.`;
    await svc.from('contents').update({ body }).eq('id', id);
    const r = await publishContent(admin.client, svc, admin.uid, id, `pub-${tag}-4`);
    expect(r).toMatchObject({ ok: false, code: 'PUBLISH_GATE_FAILED' });
    expect((r as { message: string }).message).toContain('APPROVAL_HASH:HASH_MISMATCH');
    const { data: after } = await svc.from('contents').select('status').eq('id', id).single();
    expect(after!.status).toBe('APPROVED');
  });

  it('release test 13: evidence removed from a used claim -> check_publish_gate false and the PUBLISHED transition fails', async () => {
    const d = await createDraft(svc, writerLlm(), { page_type: 'COMPARE', generations: [A.slug, B.slug] }, editor.uid);
    const id = (d as { content_id: string }).content_id;
    // other checks may fail too (B now has an unmapped review); this test looks at the EVIDENCE check and the DB guard
    const { data: used } = await svc.from('content_claims').select('claim_id').eq('content_id', id).limit(1).single();
    const before = await gateReport(svc, id);
    expect(before.checks.find((c) => c.key === 'EVIDENCE')!.passed).toBe(true);
    await svc.from('claim_evidence').delete().eq('claim_id', used!.claim_id);
    const { data: gate } = await svc.rpc('check_publish_gate', { p_content_id: id });
    expect(gate).toBe(false);
    const after = await gateReport(svc, id);
    expect(after.checks.find((c) => c.key === 'EVIDENCE')).toMatchObject({ passed: false, reason: 'CLAIM_WITHOUT_EVIDENCE' });
    // the DB refuses the PUBLISHED transition itself, whoever asks
    const { transition } = await import('../../apps/web/src/lib/db/transition');
    expect(await transition(svc, svc, { entityType: 'content', entityId: id, toState: 'PUBLISHED', actor: 'SYSTEM' })).toMatchObject({ ok: false });
  });
});
