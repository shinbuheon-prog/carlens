// D-104 /admin/partners (SYNTHETIC rows): an ADMIN lists a dealer channel and assigns + lists a banner slot; the
// public pages follow (listed and inside the period only); an expired channel stays hidden even when listed; an
// editor cannot change anything; the dealer page carries the fixed notice and no banned wording.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser, loginViaMagicLink } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
let live = '', expired = '', slot = '';

test.beforeAll(async () => {
  localEnv();
  svc = service();
  const { data: bmw } = await svc.from('brands').select('id').eq('slug', 'bmw').single();
  const { data: d } = await svc.from('dealer_channels').insert([
    { brand_id: bmw!.id, dealer_name: `SYNTHETIC Live ${tag}`, channel_url: 'https://dealer.example.invalid/live', contract_start: day(-1), contract_end: day(30) },
    { brand_id: bmw!.id, dealer_name: `SYNTHETIC Expired ${tag}`, channel_url: 'https://dealer.example.invalid/old', contract_start: day(-40), contract_end: day(-1) },
  ]).select('id,dealer_name');
  live = d!.find((x) => x.dealer_name.includes('Live'))!.id; expired = d!.find((x) => x.dealer_name.includes('Expired'))!.id;
  const { data: s } = await svc.from('ad_slots').insert({ slot_key: `syn-admin-${tag}`, page_scope: 'partners', partner_name: 'SYNTHETIC Partner', creative_url: 'https://ad.example.invalid/c.png', target_url: 'https://ad.example.invalid/', alt_ko: 'SYNTHETIC 광고' }).select('id').single();
  slot = s!.id;
});

test('admin lists a dealer and assigns a slot; public follows the listing and the period; editors cannot change', async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(admin, await ensureUser('e2e-partners-admin', 'ADMIN'), '/admin/partners');
  await admin.waitForLoadState('networkidle');
  await expect(admin.locator(`[data-admin-dealer="${expired}"]`)).toHaveAttribute('data-status', '기간 만료');
  for (const id of [live, expired]) {
    await admin.locator(`[data-admin-dealer="${id}"] [data-toggle-listed]`).click();
    await expect(admin.locator(`[data-admin-dealer="${id}"] [data-toggle-listed]`)).toHaveText(/공개 중/);
  }
  const row = admin.locator(`[data-admin-slot="syn-admin-${tag}"]`);
  await row.locator('[data-slot-scope]').selectOption('brand_footer');
  await row.locator('[data-slot-brand]').selectOption('bmw');
  await row.locator('[data-toggle-listed]').click();
  await expect(row.locator('[data-toggle-listed]')).toHaveText(/공개 중/);
  const { data: s } = await svc.from('ad_slots').select('page_scope,listed_at,listed_by,brands(slug)').eq('id', slot).single();
  expect(s).toMatchObject({ page_scope: 'brand_footer', brands: { slug: 'bmw' } });
  expect(s!.listed_by).toBeTruthy();

  const pub = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await pub.goto('/partners/dealers');
  await expect(pub.locator('[data-dealers-notice]')).toHaveText('광고 · carlens의 비교·합의·사진 선정에 영향을 주지 않습니다');
  await expect(pub.locator('body')).toContainText(`SYNTHETIC Live ${tag}`);
  await expect(pub.locator('body')).not.toContainText(`SYNTHETIC Expired ${tag}`); // listed but expired
  const link = pub.locator('[data-dealer-link]').first();
  await expect(link).toHaveAttribute('rel', /noopener/);
  expect(await link.getAttribute('href')).not.toMatch(/utm_/);
  await expect(pub.locator('body')).not.toContainText(/총점|1위|추천 차량|승자|추천 딜러|베스트 딜러|인기 딜러|법률 확인 요청|법률 검토 완료|문제없음/);
  await expect(pub.locator('main form, main input, main textarea')).toHaveCount(0);
  await pub.goto('/partners');
  await expect(pub.locator('[data-dealer-ads-guide]')).toContainText('고정 요금');
  await expect(pub.locator('body')).not.toContainText(/추천 딜러|베스트 딜러|인기 딜러|법률 확인 요청|법률 검토 완료|문제없음/);

  const editor = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(editor, await ensureUser('e2e-partners-editor', 'EDITOR'), '/admin/partners');
  await expect(editor.locator('[data-toggle-listed]')).toHaveCount(0);
  expect((await editor.request.post(`/api/v1/admin/partners/dealers/${live}`, { data: { listed: false } })).status()).toBe(403);
  expect((await editor.request.post(`/api/v1/admin/partners/slots/${slot}`, { data: { page_scope: 'compare' } })).status()).toBe(403);
  expect((await admin.request.post(`/api/v1/admin/partners/slots/${slot}`, { data: { page_scope: 'compare' } })).status()).toBe(422); // D-98 scope list
});
