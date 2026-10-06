// F10 · roadmap V2 (SYNTHETIC generation and videos): an unchecked video never shows; an ADMIN lists it in /admin/videos
// (the check is recorded as that admin) and the hub shows it as a plain YouTube link (normalized URL, 국내 first);
// unlisting removes it; an editor cannot list. No embed, no score words.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser, loginViaMagicLink } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const X = { brand: `syn-vd-${tag}`, model: `syn-video-${tag}`, slug: `syn-e2e-video-${tag}` };
let kr = '', intl = '';

test.beforeAll(async () => {
  localEnv();
  svc = service();
  await ensureUser('e2e-videos-admin', 'ADMIN');
  const { data: u } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-videos-admin').single();
  const b = await svc.from('brands').insert({ name: `SYNTHETIC ${X.brand}`, name_ko: 'SYNTHETIC 영상 브랜드', slug: X.brand }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: 'SYNTHETIC Video', model_name_ko: 'SYNTHETIC 영상', slug: X.model }).select('id').single();
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: 'SXV1', slug: X.slug, start_year: 2025, listed_at: new Date().toISOString(), listed_by: u!.id }).select('id').single();
  const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC Base', active: true, powertrain: { fuel: 'gasoline' }, verified_at: new Date().toISOString() }).select('id').single();
  await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: 50_000_000, currency: 'KRW', valid_from: '2026-09-01' });
  const { data: rows, error } = await svc.from('vehicle_videos').insert([
    { generation_id: g.data!.id, video_url: 'https://youtu.be/SYNkr00000a?t=5', title: 'SYNTHETIC 국내 영상', channel_name: 'SYNTHETIC 채널', source_country: 'KR' },
    { generation_id: g.data!.id, video_url: 'https://www.youtube.com/watch?v=SYNint0000b&list=x', title: 'SYNTHETIC Abroad video', channel_name: 'SYNTHETIC Channel', source_country: 'INT' },
  ]).select('id,video_url,source_country');
  expect(error).toBeNull();
  expect(rows!.map((r) => r.video_url).sort()).toEqual(['https://www.youtube.com/watch?v=SYNint0000b', 'https://www.youtube.com/watch?v=SYNkr00000a']);
  kr = rows!.find((r) => r.source_country === 'KR')!.id; intl = rows!.find((r) => r.source_country === 'INT')!.id;
});

test('admin lists videos after checking them; the hub shows plain YouTube links, 국내 first; editors cannot list', async ({ browser }) => {
  test.setTimeout(180_000);
  const hub = `/cars/${X.brand}/${X.model}`;
  const pub = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await pub.goto(hub);
  await expect(pub.locator('[data-browse-hub]')).toBeVisible();
  await expect(pub.locator('[data-hub-videos]')).toHaveCount(0); // nothing listed yet

  const admin = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(admin, await ensureUser('e2e-videos-admin', 'ADMIN'), '/admin/videos');
  await admin.waitForLoadState('networkidle');
  for (const id of [intl, kr]) {
    await expect(admin.locator(`[data-admin-video="${id}"]`)).toHaveAttribute('data-status', '확인 전');
    await admin.locator(`[data-admin-video="${id}"] [data-toggle-video]`).click();
    await expect(admin.locator(`[data-admin-video="${id}"] [data-toggle-video]`)).toHaveText(/공개 중/);
  }
  const { data: checked } = await svc.from('vehicle_videos').select('checked_by,checked_at,listed_at').eq('id', kr).single();
  const { data: me } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-videos-admin').single();
  expect(checked).toMatchObject({ checked_by: me!.id });
  expect(checked!.listed_at).toBeTruthy();

  await pub.goto(hub);
  const items = pub.locator('[data-hub-video]');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('SYNTHETIC 국내 영상'); // 국내 first
  await expect(items.first().locator('a')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=SYNkr00000a');
  await expect(items.first().locator('a')).toHaveAttribute('rel', /noopener/);
  await expect(pub.locator('[data-hub-videos] iframe')).toHaveCount(0);
  await expect(pub.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);

  await admin.locator(`[data-admin-video="${intl}"] [data-toggle-video]`).click(); // unlist one
  await expect(admin.locator(`[data-admin-video="${intl}"] [data-toggle-video]`)).toHaveText(/확인했고 공개하기/);
  await pub.goto(hub);
  await expect(pub.locator('[data-hub-video]')).toHaveCount(1);

  const editor = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(editor, await ensureUser('e2e-videos-editor', 'EDITOR'), '/admin/videos');
  await expect(editor.locator('[data-toggle-video]')).toHaveCount(0);
  expect((await editor.request.post(`/api/v1/admin/videos/${intl}`, { data: { listed: true } })).status()).toBe(403);
});
