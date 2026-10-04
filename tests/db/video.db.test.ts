// S14: YouTube viewing notes -> timestamped claims (SYNTHETIC video, mock oEmbed and mock LLM, no network).
//   register: watch / youtu.be / shorts are one source; oEmbed fills title + channel, or the editor types them
//   ingest:   note lines with broken times are refused with line numbers; times are stored with each line
//   extract:  evidence = TIMESTAMP mm:ss + watch?v=ID&t=Ns, excerpt = the person's note line; untimed -> NEEDS_HUMAN
//   approve:  a claim without evidence cannot be approved
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { mockLlm } from './synthetic';
import { registerSource, confirmRights, ingestSource } from '../../apps/web/src/lib/sources/service';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { decideClaim } from '../../apps/web/src/lib/claims/service';

let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);
const vid = (s: string) => `V${s}${tag}`.padEnd(11, '0').slice(0, 11); // SYNTHETIC 11-char video ids
const ok = (title: string, channel: string) => async () => new Response(JSON.stringify({ title, author_name: channel }), { headers: { 'content-type': 'application/json' } });
const down = async () => new Response('', { status: 404 });

const entity = JSON.stringify({ brand: 'Mercedes-Benz', model: 'E-Class', generation_code: 'W214', reviewed_trim: 'E 300 4MATIC', market_code: 'KR', confidence: 0.95, evidence: 'SYNTHETIC viewing note' });
const claim = (dimension: string, polarity: string, paraphrase: string, locator: { locator_type: string; locator_value: string }) => ({
  dimension, polarity, intensity: 2, claim_type: 'OPINION', paraphrase_ko: paraphrase, original_excerpt: null, trim_dependent: false, confidence: 0.9, evidence: locator,
});
const extract = (claims: unknown[]) => JSON.stringify({ review: { generation_candidate: { brand: 'Mercedes-Benz', model: 'E-Class', code: 'W214' }, reviewed_trim_candidate: 'E 300 4MATIC', market_code: 'KR', summary: 'SYNTHETIC 시청 노트 요약', test_conditions: {} }, claims });

async function videoSource(id: string, notes: string) {
  const r = await registerSource(editor.client, { url: `https://youtu.be/${id}?si=SYNTHETIC`, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', country_code: 'KR', language: 'ko', generation_slug: 'w214' }, ok('SYNTHETIC 시승기', 'SYNTHETIC 채널'));
  if (!r.ok) throw new Error(JSON.stringify(r));
  await confirmRights(editor.client, svc, editor.uid, r.id, 'LINK_ONLY');
  const i = await ingestSource(svc, r.id, editor.uid, notes);
  if (!i.ok || i.status !== 'INGESTED') throw new Error(JSON.stringify(i));
  return r.id;
}

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  process.env.LLM_MODEL_PARSE = process.env.LLM_MODEL_PARSE || 'claude-sonnet-5-5';
  svc = service();
  editor = await signedIn('s14-editor', 'EDITOR');
});

describe('register a YouTube review', () => {
  it('stores watch?v=ID, takes title and channel from oEmbed, and treats youtu.be / shorts as the same video', async () => {
    const id = vid('a');
    const r = await registerSource(editor.client, { url: `https://www.youtube.com/watch?v=${id}&t=30s&utm_source=x`, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE' }, ok('SYNTHETIC 제목', 'SYNTHETIC 채널'));
    expect(r).toMatchObject({ ok: true, oembed: 'USED' });
    const { data } = await svc.from('sources').select('canonical_url,title,publisher').eq('id', (r as { id: string }).id).single();
    expect(data).toEqual({ canonical_url: `https://www.youtube.com/watch?v=${id}`, title: 'SYNTHETIC 제목', publisher: 'SYNTHETIC 채널' });
    for (const url of [`https://youtu.be/${id}`, `https://www.youtube.com/shorts/${id}`]) {
      expect(await registerSource(editor.client, { url, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', title: 'x', publisher: 'y' })).toMatchObject({ ok: false, code: 'DUPLICATE_URL' });
    }
  });
  it('oEmbed failure asks the editor to type title and channel; typed values register; a non-YouTube link is refused', async () => {
    const url = `https://youtu.be/${vid('b')}`;
    expect(await registerSource(editor.client, { url, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE' }, down)).toMatchObject({ ok: false, status: 422, details: { oembed: 'FAILED' } });
    const r = await registerSource(editor.client, { url, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', title: 'SYNTHETIC 직접 입력 제목', publisher: 'SYNTHETIC 직접 입력 채널' }, down);
    expect(r).toMatchObject({ ok: true, oembed: 'SKIPPED' });
    const { data } = await svc.from('sources').select('title,publisher').eq('id', (r as { id: string }).id).single();
    expect(data).toEqual({ title: 'SYNTHETIC 직접 입력 제목', publisher: 'SYNTHETIC 직접 입력 채널' });
    expect(await registerSource(editor.client, { url: 'https://vimeo.com/123456', source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE' })).toMatchObject({ ok: false, status: 422 });
  });
});

describe('timestamped notes -> claims', () => {
  it('broken times are refused with line numbers', async () => {
    const r = await registerSource(editor.client, { url: `https://youtu.be/${vid('c')}`, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', title: 'SYNTHETIC', publisher: 'SYNTHETIC' });
    if (!r.ok) throw new Error(JSON.stringify(r));
    await confirmRights(editor.client, svc, editor.uid, r.id, 'LINK_ONLY');
    const bad = await ingestSource(svc, r.id, editor.uid, '02:31 좋음\n2:7 형식 오류');
    expect(bad).toMatchObject({ ok: false, status: 422, details: { lines: [{ line: 2 }] } });
  });

  it('a claim from a timed line gets TIMESTAMP evidence that opens the video at that second; excerpt is the note', async () => {
    const id = vid('d');
    const sourceId = await videoSource(id, '02:31 SYNTHETIC 3열 무릎 공간이 넉넉하다고 말함\n10:05 SYNTHETIC 고속에서 풍절음이 작다고 말함');
    const llm = mockLlm((agent) => (agent === 'entity' ? entity : extract([
      claim('SECOND_ROW', 'POS', 'SYNTHETIC 리뷰어는 뒷좌석 공간이 넉넉하다고 평가한다.', { locator_type: 'PARAGRAPH', locator_value: '1' }),
      claim('NVH', 'POS', 'SYNTHETIC 리뷰어는 고속 풍절음이 작다고 평가한다.', { locator_type: 'TIMESTAMP', locator_value: '10:05' }),
    ])));
    const out = await extractSource(svc, llm, sourceId, editor.uid);
    expect(out).toMatchObject({ ok: true, status: 'EXTRACTED', claims: 2, needs_human: false });
    const { data: ev } = await svc.from('claim_evidence').select('locator_type,locator_value,evidence_url,excerpt,claims!inner(dimension)').eq('source_id', sourceId).order('locator_value');
    expect(ev!.map((e) => [e.locator_type, e.locator_value, e.evidence_url, e.excerpt])).toEqual([
      ['TIMESTAMP', '02:31', `https://www.youtube.com/watch?v=${id}&t=151s`, 'SYNTHETIC 3열 무릎 공간이 넉넉하다고 말함'],
      ['TIMESTAMP', '10:05', `https://www.youtube.com/watch?v=${id}&t=605s`, 'SYNTHETIC 고속에서 풍절음이 작다고 말함'],
    ]);
  });

  it('a claim from a line without a time keeps a PARAGRAPH locator and sends the review to a person', async () => {
    const sourceId = await videoSource(vid('e'), 'SYNTHETIC 전반적으로 승차감이 부드럽다고 말함\n03:10 SYNTHETIC 실내가 조용하다고 말함');
    const llm = mockLlm((agent) => (agent === 'entity' ? entity : extract([
      claim('RIDE', 'POS', 'SYNTHETIC 리뷰어는 승차감이 부드럽다고 평가한다.', { locator_type: 'PARAGRAPH', locator_value: '1' }),
    ])));
    const out = await extractSource(svc, llm, sourceId, editor.uid);
    expect(out).toMatchObject({ ok: true, status: 'EXTRACTED', needs_human: true });
    expect((out as { note: string }).note).toMatch(/without a video time/);
    const { data: rev } = await svc.from('reviews').select('status').eq('source_id', sourceId).single();
    expect(rev!.status).toBe('NEEDS_HUMAN');
  });

  it('a VIDEO claim without evidence cannot be approved; with its timestamp evidence it can', async () => {
    const sourceId = await videoSource(vid('f'), '04:20 SYNTHETIC 인포테인먼트 반응이 빠르다고 말함');
    const llm = mockLlm((agent) => (agent === 'entity' ? entity : extract([
      claim('INFOTAINMENT', 'POS', 'SYNTHETIC 리뷰어는 화면 반응이 빠르다고 평가한다.', { locator_type: 'PARAGRAPH', locator_value: '1' }),
    ])));
    await extractSource(svc, llm, sourceId, editor.uid);
    const { data: rv } = await svc.from('reviews').select('id').eq('source_id', sourceId).single();
    const { data: c } = await svc.from('claims').select('id').eq('review_id', rv!.id).single();
    const { data: saved } = await svc.from('claim_evidence').select('*').eq('claim_id', c!.id).single();
    await svc.from('claim_evidence').delete().eq('claim_id', c!.id);
    expect(await decideClaim(editor.client, svc, editor.uid, c!.id as string, 'APPROVED', null)).toMatchObject({ ok: false });
    await svc.from('claim_evidence').insert(saved!);
    expect(await decideClaim(editor.client, svc, editor.uid, c!.id as string, 'APPROVED', null)).toMatchObject({ ok: true, status: 'APPROVED' });
  });
});
