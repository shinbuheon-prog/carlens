// Session 6 acceptance against the DB: votes view -> packages/consensus -> consensus_snapshots (atomic replace),
// GLOBAL vs KR_APPLICABLE (PARTIAL in, NOT_APPLICABLE / unmapped out), two runs give the same rows, is_latest moves.
// Everything lives under an isolated SYNTHETIC generation so other tests' data does not change the numbers.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service, signedIn } from './local';
import { recomputeGeneration, loadVotes } from '../../packages/consensus/src/recompute';
import { computeSnapshots, serialize } from '../../packages/consensus/src/index';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { ALL_DIMENSIONS } from '../../apps/web/src/lib/agents/matcher';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);
let gen = '';

async function one<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error || data === null) throw new Error(error?.message ?? 'no row');
  return data;
}

// review with approved claims (dimension -> polarity) and an optional confirmed mapping with given applicability
async function review(i: number, claims: [string, 'POS' | 'NEU' | 'NEG'][], applicability: Record<string, string> | null) {
  const src = await one(svc.from('sources').insert({ source_type: 'ARTICLE', canonical_url: `https://s6.fixture.invalid/${tag}/${i}`, url_hash: `s6-${tag}-${i}`, ingestion_method: 'MANUAL_TEXT', rights_status: 'LINK_ONLY' }).select('id').single()) as { id: string };
  let trimId: string | null = null;
  if (applicability) {
    const kr = await one(svc.from('trims').upsert({ generation_id: gen, market_code: 'KR', name: 'SYNTHETIC KR trim', active: true }, { onConflict: 'generation_id,market_code,name' }).select('id').single()) as { id: string };
    const rt = await one(svc.from('trims').insert({ generation_id: gen, market_code: 'US', name: `SYNTHETIC US trim ${i}`, active: true }).select('id').single()) as { id: string };
    const m = await one(svc.from('trim_mappings').insert({ review_trim_id: rt.id, kr_trim_id: kr.id, equivalence: 'CLOSE', status: 'PROPOSED' }).select('id').single()) as { id: string };
    await svc.from('trim_mapping_dimensions').insert(ALL_DIMENSIONS.map((d) => ({ mapping_id: m.id, dimension: d, applicability: applicability[d] ?? 'APPLICABLE' })));
    await svc.from('trim_mappings').update({ status: 'CONFIRMED' }).eq('id', m.id);
    trimId = rt.id;
  }
  const rv = await one(svc.from('reviews').insert({ source_id: src.id, generation_id: gen, reviewed_trim_id: trimId }).select('id').single()) as { id: string };
  for (const [d, p] of claims) {
    const c = await one(svc.from('claims').insert({ review_id: rv.id, dimension: d, polarity: p, intensity: 2, claim_type: 'OPINION', paraphrase_ko: `SYNTHETIC ${d} ${p}` }).select('id').single()) as { id: string };
    await svc.from('claim_evidence').insert({ claim_id: c.id, source_id: src.id, locator_type: 'PARAGRAPH', locator_value: '1' });
    const r = await decideClaim(editor.client, svc, editor.uid, c.id, 'APPROVED', null);
    if (!r.ok) throw new Error(JSON.stringify(r));
  }
  return { review: rv.id, source: src.id };
}

beforeAll(async () => {
  localEnv();
  svc = service();
  editor = await signedIn('s6-editor', 'EDITOR');
  const b = await one(svc.from('brands').insert({ name: 'SYNTHETIC S6', slug: `synthetic-s6-${tag}` }).select('id').single()) as { id: string };
  const v = await one(svc.from('vehicles').insert({ brand_id: b.id, model_name: 'SYNTHETIC', slug: `synthetic-s6-${tag}` }).select('id').single()) as { id: string };
  gen = (await one(svc.from('generations').insert({ vehicle_id: v.id, code: 'S6X', slug: `synthetic-s6-${tag}` }).select('id').single()) as { id: string }).id;
  // RIDE: POS (applicable), POS (partial), NEG (not applicable), NEU (no mapping); NVH: POS ×3 (applicable)
  await review(1, [['RIDE', 'POS'], ['NVH', 'POS']], {});
  await review(2, [['RIDE', 'POS'], ['NVH', 'POS']], { RIDE: 'PARTIAL' });
  await review(3, [['RIDE', 'NEG'], ['NVH', 'POS']], { RIDE: 'NOT_APPLICABLE' });
  // two approved claims on one review × dimension: POS + NEG -> tie -> NEU (one vote)
  await review(4, [['RIDE', 'POS'], ['RIDE', 'NEG']], null);
});

describe('recompute (T6.3)', () => {
  it('stores GLOBAL and KR_APPLICABLE rows from the votes view; numbers as computed by hand', async () => {
    const r = await recomputeGeneration(svc, gen, '2026-10-01T00:00:00.000Z');
    expect(r).toMatchObject({ ok: true, stored: 4 });
    const { data } = await svc.from('consensus_snapshots').select('dimension,scope,review_count,pos,neu,neg,disagreement_index,is_latest,algorithm_version').eq('generation_id', gen).eq('is_latest', true).order('dimension').order('scope');
    expect(data).toEqual([
      { dimension: 'RIDE', scope: 'GLOBAL', review_count: 4, pos: 2, neu: 1, neg: 1, disagreement_index: 0.9375, is_latest: true, algorithm_version: 'gini_v1' },
      { dimension: 'RIDE', scope: 'KR_APPLICABLE', review_count: 2, pos: 2, neu: 0, neg: 0, disagreement_index: 0, is_latest: true, algorithm_version: 'gini_v1' },
      { dimension: 'NVH', scope: 'GLOBAL', review_count: 3, pos: 3, neu: 0, neg: 0, disagreement_index: 0, is_latest: true, algorithm_version: 'gini_v1' },
      { dimension: 'NVH', scope: 'KR_APPLICABLE', review_count: 3, pos: 3, neu: 0, neg: 0, disagreement_index: 0, is_latest: true, algorithm_version: 'gini_v1' },
    ]);
  });

  it('two runs give the same rows byte for byte; only the newest set is latest; history kept', async () => {
    const a = serialize(computeSnapshots(await loadVotes(svc, gen)));
    const r2 = await recomputeGeneration(svc, gen, '2026-10-02T00:00:00.000Z');
    expect(r2.ok && serialize(r2.rows)).toBe(a);
    const { count: latest } = await svc.from('consensus_snapshots').select('id', { count: 'exact', head: true }).eq('generation_id', gen).eq('is_latest', true);
    const { count: all } = await svc.from('consensus_snapshots').select('id', { count: 'exact', head: true }).eq('generation_id', gen);
    expect([latest, all]).toEqual([4, 8]);
    const { data: run } = await svc.from('workflow_runs').select('status,actor_type,metrics').eq('entity_id', gen).eq('job_type', 'CONSENSUS_RECOMPUTE').order('started_at', { ascending: false }).limit(1).single();
    expect(run).toMatchObject({ status: 'SUCCEEDED', actor_type: 'SYSTEM', metrics: { rows: 4, algorithm_version: 'gini_v1' } });
  });

  it('the DB grade of the stored index equals the TS grade', async () => {
    const { data } = await svc.rpc('disagreement_grade', { p_index: 0.335 });
    expect(data).toBe('SOME_DISAGREEMENT');
    const { data: d2 } = await svc.rpc('disagreement_grade', { p_index: 0.3349 });
    expect(d2).toBe('AGREEMENT');
  });
});
