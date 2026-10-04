// Session 3 acceptance against the local DB: register (409 on duplicate), rights -> RIGHTS_CHECK (HUMAN, user client),
// ingest from a local static server -> INGESTED + review + snapshot + private storage object,
// robots-disallowed URL -> fetch_error + MANUAL_TEXT fallback (rights untouched, C-04), MANUAL_TEXT -> INGESTED,
// refused transitions logged as DENIED (T3.10), human transitions never use the service client (T3.11).
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from './local';
import { registerSource, confirmRights, ingestSource } from '../../apps/web/src/lib/sources/service';
import { transition } from '../../apps/web/src/lib/db/transition';

let server: Server;
let base = '';
let svc: SupabaseClient;
let editor: { client: SupabaseClient; uid: string };
let outsider: { client: SupabaseClient; uid: string };
const run = Date.now().toString(36);

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  svc = service();
  editor = await signedIn('s3-editor', 'EDITOR');
  outsider = await signedIn('s3-outsider', null);
  server = createServer((req, res) => {
    if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /blocked\n'); return; }
    if (req.url?.startsWith('/review')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>FIXTURE G60 review</title></head><body><article><p>FIXTURE: the ride is described as calm.</p><p>FIXTURE: the screen menus take time to learn.</p></article></body></html>');
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

async function newSource(path: string, extra: Record<string, unknown> = {}) {
  const r = await registerSource(editor.client, { url: `${base}${path}?run=${run}`, source_type: 'ARTICLE', ingestion_method: 'ARTICLE', publisher: 'FIXTURE publisher', country_code: 'US', language: 'en', generation_slug: 'g60', ...extra });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.id;
}

describe('register (POST /api/v1/admin/sources)', () => {
  it('editor registers a source in status NEW; the same URL with tracking params is a 409', async () => {
    const id = await newSource('/review/a');
    const { data } = await svc.from('sources').select('status,rights_status,url_hash').eq('id', id).single();
    expect(data).toMatchObject({ status: 'NEW', rights_status: 'UNKNOWN' });
    const dup = await registerSource(editor.client, { url: `${base}/review/a/?utm_source=x&run=${run}#top`, source_type: 'ARTICLE', ingestion_method: 'ARTICLE' });
    expect(dup).toMatchObject({ ok: false, status: 409, code: 'DUPLICATE_URL', details: { id } });
  });
  it('a signed-in user without an editor role cannot register (RLS)', async () => {
    const r = await registerSource(outsider.client, { url: `${base}/review/outsider?run=${run}`, source_type: 'ARTICLE', ingestion_method: 'ARTICLE' });
    expect(r).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });
  });
  it('a VIDEO source must be MANUAL_NOTE (no download or transcript scraping)', async () => {
    const r = await registerSource(editor.client, { url: 'https://www.youtube.com/watch?v=FIXTURE01', source_type: 'VIDEO', ingestion_method: 'ARTICLE' });
    expect(r).toMatchObject({ ok: false, status: 422, code: 'VALIDATION_FAILED' });
  });
});

describe('rights -> RIGHTS_CHECK (D-31, HUMAN via the user client)', () => {
  it('editor confirms rights; the transition is logged with the editor as HUMAN actor', async () => {
    const id = await newSource('/review/b');
    const r = await confirmRights(editor.client, svc, editor.uid, id, 'LINK_ONLY');
    expect(r).toEqual({ ok: true, status: 'RIGHTS_CHECK' });
    const { data: runs } = await svc.from('workflow_runs').select('actor_type,actor_user_id,to_state,status').eq('entity_id', id).eq('job_type', 'TRANSITION');
    expect(runs).toContainEqual({ actor_type: 'HUMAN', actor_user_id: editor.uid, to_state: 'RIGHTS_CHECK', status: 'SUCCEEDED' });
  });
  it('the service client cannot act as HUMAN: FORBIDDEN, and the refusal is logged as DENIED (T3.10, T3.11)', async () => {
    const id = await newSource('/review/c');
    const t = await transition(svc, svc, { entityType: 'source', entityId: id, toState: 'RIGHTS_CHECK', actor: 'HUMAN', actorUserId: editor.uid });
    expect(t).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    const { data: denied } = await svc.from('workflow_runs').select('status,error,actor_type').eq('entity_id', id).eq('status', 'DENIED');
    expect(denied).toHaveLength(1);
    expect(denied![0]!.error).toMatch(/^FORBIDDEN/);
    const { data: s } = await svc.from('sources').select('status').eq('id', id).single();
    expect(s!.status).toBe('NEW');
  });
  it('an editor cannot skip a state: NEW -> INGESTED is TRANSITION_NOT_ALLOWED and logged DENIED', async () => {
    const id = await newSource('/review/d');
    const t = await transition(editor.client, svc, { entityType: 'source', entityId: id, toState: 'INGESTED', actor: 'HUMAN', actorUserId: editor.uid });
    expect(t).toMatchObject({ ok: false, code: 'TRANSITION_NOT_ALLOWED' });
    const { count } = await svc.from('workflow_runs').select('id', { count: 'exact', head: true }).eq('entity_id', id).eq('status', 'DENIED');
    expect(count).toBe(1);
  });
});

describe('ingest (POST …/sources/{id}/ingest)', () => {
  it('local static URL -> INGESTED + review + snapshot + private storage object', async () => {
    const id = await newSource('/review/e');
    await confirmRights(editor.client, svc, editor.uid, id, 'LINK_ONLY');
    const r = await ingestSource(svc, id, editor.uid);
    expect(r).toMatchObject({ ok: true, status: 'INGESTED', paragraphs: 2 });
    const { data: s } = await svc.from('sources').select('status,raw_ref,raw_content_hash,title,fetch_error').eq('id', id).single();
    expect(s).toMatchObject({ status: 'INGESTED', title: 'FIXTURE G60 review', fetch_error: null });
    expect(s!.raw_ref).toMatch(/^source-raw\//);
    const { data: rev } = await svc.from('reviews').select('status,generation_id,market_code').eq('source_id', id).single();
    expect(rev!.status).toBe('EXTRACTED');
    const { data: g } = await svc.from('generations').select('id').eq('slug', 'g60').single();
    expect(rev!.generation_id).toBe(g!.id);
    const file = await svc.storage.from('source-raw').download((s!.raw_ref as string).replace(/^source-raw\//, ''));
    const doc = JSON.parse(await file.data!.text());
    expect(doc.paragraphs).toEqual([{ n: 1, text: 'FIXTURE: the ride is described as calm.' }, { n: 2, text: 'FIXTURE: the screen menus take time to learn.' }]);
    // the raw bucket is private: an editor's own client cannot read it
    const asEditor = await editor.client.storage.from('source-raw').download((s!.raw_ref as string).replace(/^source-raw\//, ''));
    expect(asEditor.data).toBeNull();
  });
  it('robots-disallowed URL -> fetch_error + MANUAL_TEXT fallback + "LINK_ONLY 권장"; rights_status is not changed (C-04)', async () => {
    const id = await newSource('/blocked/f');
    await confirmRights(editor.client, svc, editor.uid, id, 'LICENSED');
    const r = await ingestSource(svc, id, editor.uid);
    expect(r).toMatchObject({ ok: true, status: 'FETCH_FAILED', fallback: 'MANUAL_TEXT', fetch_error: 'ROBOTS_DISALLOWED', rights_hint: 'LINK_ONLY 권장' });
    const { data: s } = await svc.from('sources').select('status,rights_status,fetch_error').eq('id', id).single();
    expect(s).toMatchObject({ status: 'RIGHTS_CHECK', rights_status: 'LICENSED' });
    expect(s!.fetch_error).toMatch(/^ROBOTS_DISALLOWED/);
    // the editor pastes the text instead -> INGESTED as MANUAL_TEXT
    const m = await ingestSource(svc, id, editor.uid, 'FIXTURE pasted paragraph one.\n\nFIXTURE pasted paragraph two.');
    expect(m).toMatchObject({ ok: true, status: 'INGESTED', paragraphs: 2 });
    const { data: after } = await svc.from('sources').select('status,ingestion_method,fetch_error').eq('id', id).single();
    expect(after).toEqual({ status: 'INGESTED', ingestion_method: 'MANUAL_TEXT', fetch_error: null });
  });
  it('MANUAL_NOTE (video viewing notes) -> INGESTED; empty notes are refused', async () => {
    const r0 = await registerSource(editor.client, { url: `https://www.youtube.com/watch?v=${`FX${run}`.padEnd(11, '0').slice(0, 11)}`, source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', country_code: 'KR', generation_slug: 'w214', title: 'SYNTHETIC video', publisher: 'SYNTHETIC channel' });
    if (!r0.ok) throw new Error(JSON.stringify(r0));
    await confirmRights(editor.client, svc, editor.uid, r0.id, 'LINK_ONLY');
    expect(await ingestSource(svc, r0.id, editor.uid)).toMatchObject({ ok: false, status: 422 });
    expect(await ingestSource(svc, r0.id, editor.uid, 'FIXTURE note: 03:10 the reviewer calls the cabin quiet.')).toMatchObject({ ok: true, status: 'INGESTED' });
    const { data: rev } = await svc.from('reviews').select('market_code').eq('source_id', r0.id).single();
    expect(rev!.market_code).toBe('KR');
  });
  it('ingest before rights confirmation is refused; RESTRICTED is never ingested', async () => {
    const id = await newSource('/review/g');
    expect(await ingestSource(svc, id, editor.uid)).toMatchObject({ ok: false, status: 409, code: 'TRANSITION_NOT_ALLOWED' });
    const id2 = await newSource('/review/h');
    await confirmRights(editor.client, svc, editor.uid, id2, 'RESTRICTED');
    expect(await ingestSource(svc, id2, editor.uid)).toMatchObject({ ok: false, status: 409, code: 'RIGHTS_REQUIRED' });
  });
});
