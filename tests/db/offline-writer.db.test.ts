// D-118 offline Writer (SYNTHETIC data, no model call): the exported input is the same data the API Writer gets; a
// session-written draft is replayed through createDraft — cited draft -> DRAFT with a zero-cost 'offline-session' run,
// uncited sentence or a claim id outside the input -> 422 with nothing stored. Approval stays with a person.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { gateReadyGeneration, syntheticWriterOutput } from './gate-ready';
import { exportWriterInput, importOfflineDraft } from '../../apps/web/src/lib/agents/offline-writer';
import { decideContent } from '../../apps/web/src/lib/content/service';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
let A: Awaited<ReturnType<typeof gateReadyGeneration>>;
let B: Awaited<ReturnType<typeof gateReadyGeneration>>;
const tag = Date.now().toString(36);

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  svc = service();
  editor = await signedIn('offw-editor', 'EDITOR');
  A = await gateReadyGeneration(svc, editor, `${tag}w`);
  B = await gateReadyGeneration(svc, editor, `${tag}x`);
}, 240_000);

describe('offline Writer (D-118)', () => {
  it('export -> session draft -> import lands in DRAFT with an offline, zero-cost run; editors still cannot approve', async () => {
    const e = await exportWriterInput(svc, { page_type: 'VEHICLE_HUB', generations: [A.slug] });
    expect(e.ok).toBe(true);
    if (!e.ok) return;
    expect(e.value.canonical_path).toBe(`/cars/${A.brandSlug}/${A.modelSlug}`);
    expect(e.value.input.claims.map((c) => c.id).sort()).toEqual([...A.claimIds].sort());

    const before = process.env.LLM_MODEL_WRITE;
    const r = await importOfflineDraft(svc, { page_type: 'VEHICLE_HUB', generations: [A.slug], writer_output: syntheticWriterOutput(e.value.input), session_note: 'SYNTHETIC session' });
    expect(r).toMatchObject({ ok: true, status: 'DRAFT', version: 1, canonical_path: e.value.canonical_path });
    expect(process.env.LLM_MODEL_WRITE).toBe(before); // env restored
    const id = (r as { content_id: string }).content_id;
    const { count: links } = await svc.from('content_claims').select('claim_id', { count: 'exact', head: true }).eq('content_id', id);
    expect(links).toBeGreaterThan(0);
    const { data: run } = await svc.from('workflow_runs').select('status,model_id,prompt_version,cost_usd,metrics').eq('entity_id', id).eq('job_type', 'WRITE').single();
    expect(run).toMatchObject({ status: 'SUCCEEDED', model_id: 'offline-session', prompt_version: expect.stringMatching(/-offline$/) });
    expect(Number(run!.cost_usd)).toBe(0);
    expect(run!.metrics).toMatchObject({ offline: true, session_note: 'SYNTHETIC session' });
    expect(await decideContent(editor.client, svc, editor.uid, id, 'APPROVE', null)).toMatchObject({ ok: false });
  });

  it('an uncited sentence or a claim outside the input -> 422, nothing stored', async () => {
    const e = await exportWriterInput(svc, { page_type: 'VEHICLE_HUB', generations: [B.slug] });
    if (!e.ok) throw new Error(e.message);
    const path = e.value.canonical_path;
    const uncited = syntheticWriterOutput(e.value.input);
    uncited.sections[0]!.claim_ids = []; uncited.sections[0]!.trim_ids = [];
    expect(await importOfflineDraft(svc, { page_type: 'VEHICLE_HUB', generations: [B.slug], writer_output: uncited })).toMatchObject({ ok: false, status: 422 });
    const foreign = syntheticWriterOutput(e.value.input);
    foreign.sections[0]!.claim_ids = [A.claimIds[0]!]; // approved, but another generation's claim
    expect(await importOfflineDraft(svc, { page_type: 'VEHICLE_HUB', generations: [B.slug], writer_output: foreign })).toMatchObject({ ok: false, status: 422 });
    expect(await importOfflineDraft(svc, { page_type: 'VEHICLE_HUB', generations: [B.slug], writer_output: { sections: 'x' } })).toMatchObject({ ok: false, status: 422, code: 'VALIDATION_FAILED' });
    const { data: c } = await svc.from('contents').select('id,status,body').eq('canonical_path', path).maybeSingle();
    if (c) {
      expect(c.status).not.toBe('DRAFT');
      expect((c.body as { sections: unknown[] }).sections).toEqual([]);
      const { count } = await svc.from('content_claims').select('claim_id', { count: 'exact', head: true }).eq('content_id', c.id);
      expect(count).toBe(0);
    }
  });
});
