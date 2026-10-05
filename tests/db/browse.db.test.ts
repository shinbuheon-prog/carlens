// S13: browse data and Dream Garage against the local DB (SYNTHETIC generations). Listing is done by an ADMIN on the
// user client (D-88); photos are checked by an editor (D-83); the garage stores HMAC keys only (D-85).
import { createRequire } from 'node:module';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service, signedIn } from './local';
import { setListing, checkPhoto } from '../../apps/web/src/lib/catalog/service';
import { addToGarage, listGarage, removeFromGarage, visitorKey } from '../../apps/web/src/lib/garage/service';
import { mirrorPhoto, type Fetcher } from '../../apps/web/src/lib/catalog/mirror';

let svc: SupabaseClient;
let admin: { client: SupabaseClient; uid: string };
let editor: { client: SupabaseClient; uid: string };
const tag = Date.now().toString(36);
const slug = `syn-browse-${tag}`;
let imageId = '';

beforeAll(async () => {
  localEnv();
  process.env.PREVIEW_TOKEN_SECRET ||= 'SYNTHETIC-test-secret-0123456789abcdef';
  svc = service();
  admin = await signedIn('s13-admin', 'ADMIN');
  editor = await signedIn('s13-editor', 'EDITOR');
  const b = await svc.from('brands').insert({ name: `SYNTHETIC Browse ${tag}`, slug: `syn-bb-${tag}` }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: 'SYNTHETIC Browse', slug: `syn-bm-${tag}` }).select('id').single();
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: `BR${tag.slice(-4).toUpperCase()}`, slug }).select('id').single();
  const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC KR', active: true, verified_at: new Date().toISOString() }).select('id').single();
  await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: 61_000_000, currency: 'KRW', valid_from: '2026-09-01' });
  const im = await svc.from('vehicle_images').insert({ generation_id: g.data!.id, image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC.jpg', source_page_url: `https://commons.wikimedia.org/wiki/File:SYNTHETIC_${tag}.jpg`, license: 'CC0', retrieved_at: '2026-10-04' }).select('id').single();
  imageId = im.data!.id as string;
});

describe('catalog desk + browse views', () => {
  it('an EDITOR cannot list; an ADMIN lists; the card appears with the verified price', async () => {
    expect(await setListing(editor.client, editor.uid, slug, true)).toMatchObject({ ok: false, status: 403 });
    expect(await setListing(admin.client, admin.uid, slug, true)).toEqual({ ok: true });
    const { data } = await svc.from('v_discover_cards').select('start_price,tier,image_url').eq('generation_slug', slug).single();
    expect(Number(data!.start_price)).toBe(61_000_000);
    expect(data!.tier).toBe('TIER_B');
    expect(data!.image_url).toBeNull(); // photo not checked yet
  });
  it('an editor checks the photo as themselves; then it is public', async () => {
    expect(await checkPhoto(editor.client, editor.uid, imageId, true)).toEqual({ ok: true });
    const { data } = await svc.from('v_vehicle_images').select('license').eq('generation_slug', slug);
    expect(data).toEqual([{ license: 'CC0' }]);
    const { data: row } = await svc.from('vehicle_images').select('checked_by').eq('id', imageId).single();
    expect(row!.checked_by).toBe(editor.uid);
  });
  it('D-91: a checked photo is copied into vehicle-images (1600 + 800) with a synthetic fetcher; others are refused', async () => {
    const seen: string[] = [];
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]); // SYNTHETIC bytes
    const fake: Fetcher = async (url, init) => { seen.push(`${url} ${((init.headers as Record<string, string>)['user-agent'] ?? '').slice(0, 7)}`); return new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }); };
    const r = await mirrorPhoto(svc, imageId, fake);
    expect(r.ok).toBe(true);
    expect(seen.map((s) => s.split(' ')[0])).toEqual(['https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC.jpg?width=1600', 'https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC.jpg?width=800']);
    expect(seen[0]!.endsWith('carlens')).toBe(true);
    const { data: row } = await svc.from('vehicle_images').select('storage_path,generation_id').eq('id', imageId).single();
    expect(row!.storage_path).toBe(`vehicle-images/${row!.generation_id}/${imageId}-1600.jpg`);
    const { data: files } = await svc.storage.from('vehicle-images').list(row!.generation_id as string);
    expect((files ?? []).map((f) => f.name).sort()).toEqual([`${imageId}-1600.jpg`, `${imageId}-800.jpg`]);
    const { data: card } = await svc.from('v_vehicle_images').select('storage_path').eq('image_id', imageId).single();
    expect(card!.storage_path).toBe(row!.storage_path);
    // second call is a no-op; an unchecked photo or a non-Commons host is never fetched
    expect(await mirrorPhoto(svc, imageId, async () => { throw new Error('must not fetch'); })).toEqual({ ok: true, storage_path: row!.storage_path });
    const other = await svc.from('vehicle_images').insert({ generation_id: row!.generation_id, image_url: 'https://media.example-oem.invalid/a.jpg', source_page_url: 'https://media.example-oem.invalid/a', license: 'OEM_MEDIA', retrieved_at: '2026-10-04' }).select('id').single();
    expect(await mirrorPhoto(svc, other.data!.id as string, async () => { throw new Error('must not fetch'); })).toEqual({ ok: false, reason: 'not checked' });
  });
  it('D-91: a photo with plate regions is copied blurred, credited as changed, and only then public', async () => {
    // sharp is a dependency of apps/web (D-91 blur), not of the repo root: load it from there
    const sharp = createRequire(path.resolve(__dirname, '../../apps/web/package.json'))('sharp') as (o: { create: { width: number; height: number; channels: 3; background: { r: number; g: number; b: number } } }) => { jpeg(): { toBuffer(): Promise<Buffer> } };
    const jpeg = await sharp({ create: { width: 64, height: 32, channels: 3, background: { r: 200, g: 200, b: 200 } } }).jpeg().toBuffer(); // SYNTHETIC
    const { data: g } = await svc.from('generations').select('id').eq('slug', slug).single();
    const im = await svc.from('vehicle_images').insert({ generation_id: g!.id, image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC-plate.jpg', source_page_url: `https://commons.wikimedia.org/wiki/File:SYNTHETIC_plate_${tag}.jpg`, license: 'CC BY-SA 4.0', changes: 'Commons 제공 1600px 축소본', retrieved_at: '2026-10-04', blur_regions: [{ x: 0.4, y: 0.6, w: 0.2, h: 0.2 }] }).select('id').single();
    const id = im.data!.id as string;
    expect(await checkPhoto(editor.client, editor.uid, id, true)).toEqual({ ok: true });
    expect((await svc.from('v_vehicle_images').select('image_id').eq('image_id', id)).data).toEqual([]); // not public before the blurred copy
    const r = await mirrorPhoto(svc, id, async () => new Response(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg' } }));
    expect(r.ok).toBe(true);
    const { data: row } = await svc.from('vehicle_images').select('changes,storage_path').eq('id', id).single();
    expect(row!.changes).toBe('Commons 제공 1600px 축소본 · 번호판 흐림 처리');
    expect((await svc.from('v_vehicle_images').select('image_id').eq('image_id', id)).data).toEqual([{ image_id: id }]);
  });
  it('plate detector (2026-10-05): a checked photo without boxes gets padded boxes from the vision agent, is copied blurred, and is never sent twice', async () => {
    process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
    const sharp = createRequire(path.resolve(__dirname, '../../apps/web/package.json'))('sharp') as (o: { create: { width: number; height: number; channels: 3; background: { r: number; g: number; b: number } } }) => { jpeg(): { toBuffer(): Promise<Buffer> } };
    const jpeg = await sharp({ create: { width: 64, height: 32, channels: 3, background: { r: 90, g: 120, b: 160 } } }).jpeg().toBuffer(); // SYNTHETIC
    const fetcher = async () => new Response(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg' } });
    const { data: g } = await svc.from('generations').select('id').eq('slug', slug).single();
    const add = async (n: string) => (await svc.from('vehicle_images').insert({ generation_id: g!.id, image_url: `https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC-auto-${n}.jpg`, source_page_url: `https://commons.wikimedia.org/wiki/File:SYNTHETIC_auto_${n}_${tag}.jpg`, license: 'CC BY-SA 4.0', retrieved_at: '2026-10-05' }).select('id').single()).data!.id as string;
    const withPlate = await add('plate'), noPlate = await add('clean');
    for (const id of [withPlate, noPlate]) expect(await checkPhoto(editor.client, editor.uid, id, true)).toEqual({ ok: true });
    const seen: { images: number; system: string }[] = [];
    const vision = (plates: unknown[]) => (async (req: { system: string; images?: unknown[] }) => { seen.push({ images: req.images?.length ?? 0, system: req.system }); return { text: JSON.stringify({ plates }), inputTokens: 1200, outputTokens: 30 }; }) as never;

    expect((await mirrorPhoto(svc, withPlate, fetcher, vision([{ x: 0.4, y: 0.7, w: 0.2, h: 0.08 }]))).ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.images).toBe(1);
    expect(seen[0]!.system).toContain('license plates');
    const { data: a } = await svc.from('vehicle_images').select('blur_regions,changes').eq('id', withPlate).single();
    expect(a!.blur_regions).toEqual([{ x: 0.35, y: 0.68, w: 0.3, h: 0.12 }]); // padded 25% per side
    expect(a!.changes).toContain('번호판 흐림 처리');
    const { data: runs } = await svc.from('workflow_runs').select('job_type,entity_type,actor_type,status,prompt_version').eq('entity_id', withPlate).eq('job_type', 'PLATE_DETECT');
    expect(runs).toEqual([{ job_type: 'PLATE_DETECT', entity_type: 'vehicle_image', actor_type: 'SERVICE_AGENT', status: 'SUCCEEDED', prompt_version: 'plate_detector@1.0.0' }]);

    expect((await mirrorPhoto(svc, noPlate, fetcher, vision([]))).ok).toBe(true);
    const { data: b } = await svc.from('vehicle_images').select('blur_regions,changes').eq('id', noPlate).single();
    expect(b!.blur_regions).toEqual([]);
    expect(b!.changes ?? '').not.toContain('번호판');
    // once recorded (found or not), the photo is never sent again
    const { detectPlates } = await import('../../apps/web/src/lib/catalog/plates');
    const never = (async () => { throw new Error('must not call the model again'); }) as never;
    expect(await detectPlates(svc, never, noPlate, jpeg.buffer as ArrayBuffer)).toEqual({ ok: true, regions: [], skipped: 'ALREADY_DETECTED' });
    expect(await detectPlates(svc, never, withPlate, jpeg.buffer as ArrayBuffer)).toMatchObject({ ok: true, skipped: 'HAS_REGIONS' });
  });
  it('v_browse_hub returns the KR trim with its current price', async () => {
    const { data } = await svc.from('v_browse_hub').select('kr_trims,has_review_intelligence').eq('generation_slug', slug).single();
    expect(data!.has_review_intelligence).toBe(false);
    expect((data!.kr_trims as { name: string; price: number }[]).map((t) => [t.name, Number(t.price)])).toEqual([['SYNTHETIC KR', 61_000_000]]);
  });
});

describe('Dream Garage (D-85)', () => {
  const key = () => visitorKey(`00000000-0000-4000-8000-${tag.padStart(12, '0').slice(-12)}`);
  it('adds once, lists, removes; stores only the HMAC', async () => {
    expect(await addToGarage(svc, key(), slug, 'DISCOVER')).toEqual({ ok: true, slugs: [slug] });
    expect(await addToGarage(svc, key(), slug, 'DISCOVER')).toEqual({ ok: true, slugs: [slug] });
    const { data: rows } = await svc.from('garage_items').select('visitor_key_hash,source_surface').eq('visitor_key_hash', key());
    expect(rows).toEqual([{ visitor_key_hash: key(), source_surface: 'DISCOVER' }]);
    expect(await removeFromGarage(svc, key(), slug)).toEqual({ ok: true, slugs: [] });
    expect(await listGarage(svc, key())).toEqual([]);
  });
  it('refuses an unlisted generation, and drops a car when it is unlisted', async () => {
    expect(await addToGarage(svc, key(), 'g60-does-not-exist', null)).toMatchObject({ ok: false, status: 404 });
    await addToGarage(svc, key(), slug, null);
    await setListing(admin.client, admin.uid, slug, false);
    expect(await listGarage(svc, key())).toEqual([]);
    await setListing(admin.client, admin.uid, slug, true);
    expect(await listGarage(svc, key())).toEqual([slug]);
  });
});
