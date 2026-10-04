// Session 5 acceptance: 4 synthetic reviews end MAPPED; low confidence stops at NEEDS_HUMAN; a CONFIRMED mapping has
// 14 applicability rows; MAPPED only by HUMAN; KR reviews get a PROPOSED SAME self-mapping; price history closes the
// open row; FACT verification is append-only by the signed-in person.
// KR trims are inserted with official-list NAMES only (no prices); prices in tests are SYNTHETIC.
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { fixtures, ingestFixture, mockLlm } from './synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { runMatcher, ALL_DIMENSIONS } from '../../apps/web/src/lib/agents/matcher';
import { confirmMapping } from '../../apps/web/src/lib/mappings/service';
import { addPrice, verifyClaim, markVerified } from '../../apps/web/src/lib/vehicles/service';
import { transition } from '../../apps/web/src/lib/db/transition';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);
const gen: Record<string, string> = {};
const kr: Record<string, string> = {};
const KR_NAMES: Record<string, string[]> = { g60: ['520i', '520i M 스포츠', '530i xDrive'], w214: ['E 200 AVANTGARDE', 'E 200 EXCLUSIVE', 'E 450 4MATIC AMG Line', 'E 450 4MATIC EXCLUSIVE'] };
const allApplicable = Object.fromEntries(ALL_DIMENSIONS.map((d) => [d, 'APPLICABLE']));

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  svc = service();
  editor = await signedIn('s5-editor', 'EDITOR');
  for (const slug of ['g60', 'w214']) {
    const { data: g } = await svc.from('generations').select('id').eq('slug', slug).single();
    gen[slug] = g!.id as string;
    for (const name of KR_NAMES[slug]!) {
      const { data: t } = await svc.from('trims').upsert({ generation_id: g!.id, market_code: 'KR', name, active: true }, { onConflict: 'generation_id,market_code,name' }).select('id').single();
      kr[name] = t!.id as string;
    }
  }
  // repeatable runs on the same local DB: mappings to these KR trims start from nothing
  await svc.from('trim_mappings').delete().in('kr_trim_id', Object.values(kr));
});

async function extracted(i: number, suffix: string) {
  const f = fixtures()[i]!;
  const sourceId = await ingestFixture(editor, svc, f, `${tag}-${suffix}`);
  const r = await extractSource(svc, mockLlm(), sourceId, editor.uid);
  if (!r.ok || r.status !== 'EXTRACTED') throw new Error(JSON.stringify(r));
  return { f, reviewId: r.review_id };
}
const status = async (id: string) => ((await svc.from('reviews').select('status').eq('id', id).single()).data!.status as string);

describe('matcher + mapping desk: 4 synthetic reviews end MAPPED', () => {
  it('KR exact trims MATCH with a PROPOSED SAME self-mapping; US trims stop at NEEDS_HUMAN; a person confirms all four', async () => {
    const [enG60, enW214, koG60, koW214] = [await extracted(0, 'm0'), await extracted(1, 'm1'), await extracted(2, 'm2'), await extracted(3, 'm3')];

    const mKoG60 = await runMatcher(svc, koG60.reviewId);
    expect(mKoG60).toMatchObject({ ok: true, status: 'MATCHED', confidence: 1, best: { name: '520i' } });
    const selfId = (mKoG60 as { self_mapping_id: string }).self_mapping_id;
    const { data: self } = await svc.from('trim_mappings').select('review_trim_id,kr_trim_id,equivalence,status,trim_mapping_dimensions(applicability)').eq('id', selfId).single();
    expect(self).toMatchObject({ review_trim_id: kr['520i'], kr_trim_id: kr['520i'], equivalence: 'SAME', status: 'PROPOSED' });
    expect((self!.trim_mapping_dimensions as { applicability: string }[]).every((d) => d.applicability === 'APPLICABLE')).toBe(true);
    expect(await runMatcher(svc, koW214.reviewId)).toMatchObject({ status: 'MATCHED', best: { name: 'E 200 EXCLUSIVE' } });
    // 540i is not sold in KR; E 450 4MATIC is ambiguous between two KR packages -> NEEDS_HUMAN, the agent stops
    expect(await runMatcher(svc, enG60.reviewId)).toMatchObject({ status: 'NEEDS_HUMAN', confidence: 0 });
    const mW = await runMatcher(svc, enW214.reviewId);
    expect(mW).toMatchObject({ status: 'NEEDS_HUMAN' });
    expect((mW as { confidence: number }).confidence).toBeLessThan(0.85);
    for (const r of [enG60, enW214]) expect(await status(r.reviewId)).toBe('NEEDS_HUMAN');

    // the agent can never move a review to MAPPED
    expect(await transition(svc, svc, { entityType: 'review', entityId: koG60.reviewId, toState: 'MAPPED', actor: 'SERVICE_AGENT' })).toMatchObject({ ok: false, code: 'TRANSITION_NOT_ALLOWED' });

    // a person confirms: KR self-mappings, and the US trims with the trim the reviewer drove
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: koG60.reviewId, review_trim_id: kr['520i'], kr_trim_id: kr['520i']!, equivalence: 'SAME', dimensions: allApplicable })).toMatchObject({ ok: true, mapping_id: selfId });
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: koW214.reviewId, review_trim_id: kr['E 200 EXCLUSIVE'], kr_trim_id: kr['E 200 EXCLUSIVE']!, equivalence: 'SAME', dimensions: allApplicable })).toMatchObject({ ok: true });
    const usDims = { ...allApplicable, POWERTRAIN: 'NOT_APPLICABLE', EFFICIENCY: 'NOT_APPLICABLE', RIDE: 'PARTIAL', AS_NETWORK: 'NOT_APPLICABLE', RESIDUAL: 'NOT_APPLICABLE', PROMOTION_VOLATILITY: 'NOT_APPLICABLE', KR_OPTION_FIT: 'NOT_APPLICABLE' };
    const usG60 = await confirmMapping(editor.client, svc, editor.uid, { review_id: enG60.reviewId, review_trim: { name: `540i xDrive SYNTHETIC-${tag}`, market_code: 'US' }, kr_trim_id: kr['530i xDrive']!, equivalence: 'DIFFERENT_POWERTRAIN', delta_notes: 'SYNTHETIC: 직렬 6기통(US) vs 4기통(KR), 구동 방식 동일', dimensions: usDims });
    expect(usG60).toMatchObject({ ok: true, reused: false });
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: enW214.reviewId, review_trim: { name: `E 450 4MATIC SYNTHETIC-${tag}`, market_code: 'US' }, kr_trim_id: kr['E 450 4MATIC EXCLUSIVE']!, equivalence: 'CLOSE', delta_notes: 'SYNTHETIC: 미국 사양 옵션 구성 차이', dimensions: usDims })).toMatchObject({ ok: true });

    for (const r of [enG60, enW214, koG60, koW214]) expect(await status(r.reviewId)).toBe('MAPPED');
    const { data: m } = await svc.from('trim_mappings').select('status,reviewed_by,trim_mapping_dimensions(dimension,applicability)').eq('id', (usG60 as { mapping_id: string }).mapping_id).single();
    expect(m!.status).toBe('CONFIRMED');
    expect(m!.reviewed_by).toBe(editor.uid);
    expect((m!.trim_mapping_dimensions as unknown[]).length).toBe(14);
    const { data: runs } = await svc.from('workflow_runs').select('actor_type,actor_user_id').eq('entity_id', enG60.reviewId).eq('to_state', 'MAPPED').eq('status', 'SUCCEEDED');
    expect(runs).toEqual([{ actor_type: 'HUMAN', actor_user_id: editor.uid }]);
    // votes now carry applicability from the CONFIRMED mapping (approve one claim to see it)
    const { data: claim } = await svc.from('claims').select('id').eq('review_id', enG60.reviewId).eq('dimension', 'POWERTRAIN').single();
    const { decideClaim } = await import('../../apps/web/src/lib/claims/service');
    await decideClaim(editor.client, svc, editor.uid, claim!.id, 'APPROVED', null);
    const { data: vote } = await svc.from('review_dimension_votes').select('applicability').eq('review_id', enG60.reviewId).eq('dimension', 'POWERTRAIN').single();
    expect(vote!.applicability).toBe('NOT_APPLICABLE');
  });

  it('a second KR review of the same trim reuses the CONFIRMED mapping (one per review trim, C-14)', async () => {
    const again = await extracted(2, 'm4');
    expect(await runMatcher(svc, again.reviewId)).toMatchObject({ status: 'MATCHED' });
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: again.reviewId, review_trim_id: kr['520i'], kr_trim_id: kr['520i']!, equivalence: 'SAME', dimensions: allApplicable })).toMatchObject({ ok: true, reused: true });
    expect(await status(again.reviewId)).toBe('MAPPED');
  });

  it('refuses: missing axes, a non-SAME mapping without delta notes, mapping before matching, a CONFIRMED mapping without its 14 rows', async () => {
    const r = await extracted(0, 'm5');
    const partial = { ...allApplicable } as Record<string, string>;
    delete partial.KR_OPTION_FIT;
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: r.reviewId, review_trim_id: kr['520i'], kr_trim_id: kr['520i']!, equivalence: 'SAME', dimensions: partial })).toMatchObject({ ok: false, status: 422 });
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: r.reviewId, review_trim: { name: 'x', market_code: 'US' }, kr_trim_id: kr['520i']!, equivalence: 'CLOSE', dimensions: allApplicable })).toMatchObject({ ok: false, status: 422 });
    expect(await confirmMapping(editor.client, svc, editor.uid, { review_id: r.reviewId, review_trim_id: kr['520i'], kr_trim_id: kr['520i']!, equivalence: 'SAME', dimensions: allApplicable })).toMatchObject({ ok: false, code: 'TRANSITION_NOT_ALLOWED' });
    // DB constraint: a CONFIRMED mapping with fewer than 14 rows cannot be committed
    const { data: t } = await svc.from('trims').insert({ generation_id: gen.g60, market_code: 'US', name: `SYNTHETIC orphan ${tag}`, active: true }).select('id').single();
    const bad = await svc.from('trim_mappings').insert({ review_trim_id: t!.id, kr_trim_id: kr['520i'], equivalence: 'CLOSE', status: 'CONFIRMED' });
    expect(bad.error?.message).toBe('VALIDATION_FAILED');
  });
});

describe('vehicle fact check', () => {
  it('a new price closes the open row the day before; verified_at is set by the person', async () => {
    // a SYNTHETIC KR trim: real trims carry seeded official prices that tests must not overwrite (seed refuses a changed price)
    const { data: st } = await svc.from('trims').insert({ generation_id: gen.w214, market_code: 'KR', name: `SYNTHETIC FactCheck ${tag}`, active: true }).select('id').single();
    const trim = st!.id as string;
    expect(await addPrice(editor.client, trim, { price: 10_000_000, valid_from: '2026-01-01' })).toMatchObject({ ok: true, closed: 0 });
    expect(await addPrice(editor.client, trim, { price: 11_000_000, valid_from: '2026-09-01' })).toMatchObject({ ok: true, closed: 1 });
    expect(await addPrice(editor.client, trim, { price: 12_000_000, valid_from: '2026-08-01' })).toMatchObject({ ok: false, status: 409 });
    const { data } = await svc.from('trim_price_history').select('price,valid_from,valid_to').eq('trim_id', trim).order('valid_from');
    expect(data).toEqual([{ price: 10000000, valid_from: '2026-01-01', valid_to: '2026-08-31' }, { price: 11000000, valid_from: '2026-09-01', valid_to: null }]);
    expect(await markVerified(editor.client, editor.uid, trim)).toEqual({ ok: true });
    const { data: t } = await svc.from('trims').select('verified_at,verified_by').eq('id', trim).single();
    expect(t!.verified_by).toBe(editor.uid);
    expect(Date.now() - Date.parse(t!.verified_at as string)).toBeLessThan(60_000);
  });

  it('FACT claims get append-only verifications by the signed-in person; OPINION claims are refused', async () => {
    const r = await extracted(1, 'v1');
    const { data: claims } = await svc.from('claims').select('id,claim_type').eq('review_id', r.reviewId);
    const opinion = claims!.find((c) => c.claim_type === 'OPINION')!;
    expect(await verifyClaim(editor.client, editor.uid, opinion.id, { result: 'VERIFIED', method: 'HUMAN' })).toMatchObject({ ok: false, status: 422 });
    // turn one claim into a FACT through the editor (as a reviewer would correct the type)
    const { editClaim } = await import('../../apps/web/src/lib/claims/service');
    await editClaim(editor.client, svc, editor.uid, opinion.id, { claim_type: 'FACT' });
    const { data: off } = await svc.from('sources').select('id').eq('source_type', 'OFFICIAL').limit(1).maybeSingle();
    expect(await verifyClaim(editor.client, editor.uid, opinion.id, { result: 'VERIFIED', method: 'OEM_DOC' })).toMatchObject({ ok: false, status: 422 });
    expect(await verifyClaim(editor.client, editor.uid, opinion.id, { result: 'CONFLICT', method: 'HUMAN', note: 'SYNTHETIC 가격표와 다름' })).toMatchObject({ ok: true });
    if (off) expect(await verifyClaim(editor.client, editor.uid, opinion.id, { result: 'VERIFIED', method: 'OEM_DOC', evidence_source_id: off.id })).toMatchObject({ ok: true });
    const { data: v } = await svc.from('claim_verifications').select('result,verified_by').eq('claim_id', opinion.id).order('verified_at');
    expect(v!.every((x) => x.verified_by === editor.uid)).toBe(true);
    expect(v![0]!.result).toBe('CONFLICT');
    // append-only (D-26): the editor cannot rewrite history
    const upd = await editor.client.from('claim_verifications').update({ result: 'VERIFIED' }).eq('claim_id', opinion.id).select('id');
    expect(upd.data ?? []).toEqual([]);
  });
});
