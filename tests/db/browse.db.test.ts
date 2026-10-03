// S13: browse data and Dream Garage against the local DB (SYNTHETIC generations). Listing is done by an ADMIN on the
// user client (D-88); photos are checked by an editor (D-83); the garage stores HMAC keys only (D-85).
import { beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service, signedIn } from './local';
import { setListing, checkPhoto } from '../../apps/web/src/lib/catalog/service';
import { addToGarage, listGarage, removeFromGarage, visitorKey } from '../../apps/web/src/lib/garage/service';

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
