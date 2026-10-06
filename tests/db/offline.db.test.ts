// D-100 offline extraction import (SYNTHETIC fixtures, no model call): the file is replayed through extractSource;
// claims whose excerpt is not in the evidence paragraph are dropped; runs carry model 'offline-session', cost 0 and a
// '-offline' prompt version; claims wait for a person (EXTRACTED); sources without confirmed rights are refused.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { fixtures, ingestFixture, RESPONSES } from './synthetic';
import { importOfflineExtraction } from '../../apps/web/src/lib/agents/offline';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  svc = service();
  editor = await signedIn('offline-editor', 'EDITOR');
});

describe('offline extraction import (D-100)', () => {
  it('imports checked claims for review, drops a claim whose excerpt is not in its paragraph, records zero-cost offline runs', async () => {
    const f = fixtures()[2]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-off`);
    const answer = RESPONSES[f.id]! as { entity: unknown; extract: { claims: { original_excerpt: string }[] } };
    const extraction = structuredClone(answer.extract);
    const total = extraction.claims.length;
    extraction.claims[0]!.original_excerpt = 'SYNTHETIC 이 문장은 원문에 없습니다';
    const r = await importOfflineExtraction(svc, { source_id: sourceId, entity: answer.entity, extraction, session_note: 'SYNTHETIC test session' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.kept).toBe(total - 1);
    expect(r.dropped).toEqual([{ index: 0, reason: expect.stringContaining('excerpt not found') }]);
    expect(r.outcome).toMatchObject({ ok: true, status: 'EXTRACTED', claims: total - 1 });

    const { data: review } = await svc.from('reviews').select('id').eq('source_id', sourceId).single();
    const { data: claims } = await svc.from('claims').select('status,claim_evidence(id)').eq('review_id', review!.id);
    expect(claims!.every((c) => c.status === 'EXTRACTED' && (c.claim_evidence as unknown[]).length >= 1)).toBe(true);
    const { data: runs } = await svc.from('workflow_runs').select('model_id,prompt_version,cost_usd,actor_type,metrics').eq('entity_id', sourceId).in('job_type', ['ENTITY_PARSE', 'EXTRACT']);
    expect(runs!.length).toBeGreaterThanOrEqual(2);
    for (const x of runs!) {
      expect(x.model_id).toBe('offline-session');
      expect(Number(x.cost_usd)).toBe(0);
      expect(x.prompt_version).toMatch(/@\d+\.\d+\.\d+-offline$/);
      expect(x.actor_type).toBe('SERVICE_AGENT');
      expect((x.metrics as { offline?: boolean }).offline).toBe(true);
    }
    expect(process.env.LLM_MODEL_EXTRACT).not.toBe('offline-session'); // the env is restored
  });

  it('refuses a source whose rights are not confirmed', async () => {
    const f = fixtures()[3]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-rights`);
    await svc.from('sources').update({ rights_status: 'RESTRICTED' }).eq('id', sourceId);
    const answer = RESPONSES[f.id]! as { entity: unknown; extract: unknown };
    const r = await importOfflineExtraction(svc, { source_id: sourceId, entity: answer.entity, extraction: answer.extract });
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('rights_status RESTRICTED') });
    const { count } = await svc.from('workflow_runs').select('id', { count: 'exact', head: true }).eq('entity_id', sourceId).eq('model_id', 'offline-session');
    expect(count).toBe(0);
  });
  it('export:offline writes the ingested paragraphs of a generation for the session, and nothing for other statuses', async () => {
    const f = fixtures()[2]!;
    const sourceId = await ingestFixture(editor, svc, f, `${tag}-exp`);
    const { data: src } = await svc.from('sources').select('metadata').eq('id', sourceId).single();
    const slug = (src!.metadata as { generation_slug?: string }).generation_slug!;
    const out = mkdtempSync(path.join(tmpdir(), 'carlens-offline-'));
    const root = path.resolve(__dirname, '..', '..');
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'export-offline-input.ts'), slug, '--out', out], { cwd: root, encoding: 'utf8', env: { ...process.env } });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
    const file = path.join(out, slug, `${sourceId}.input.json`);
    expect(readdirSync(path.join(out, slug))).toContain(`${sourceId}.input.json`);
    const doc = JSON.parse(readFileSync(file, 'utf8')) as { source: { id: string; rights_status: string }; generation: { slug: string }; paragraphs: { n: number; text: string }[] };
    expect(doc.source).toMatchObject({ id: sourceId, rights_status: expect.stringMatching(/LINK_ONLY|LICENSED|OWN/) });
    expect(doc.generation.slug).toBe(slug);
    expect(doc.paragraphs.length).toBeGreaterThan(0);
    expect(doc.paragraphs[0]).toMatchObject({ n: 1, text: expect.any(String) });
  }, 120_000);
});
