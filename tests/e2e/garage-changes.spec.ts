/// <reference lib="dom" /> // page.evaluate callbacks run in the browser
// Track G · G3-1 (SYNTHETIC generation): /garage shows what changed in a saved car's official data since this
// browser's last visit (browser storage only): nothing on the first visit, the price change after a new official price,
// nothing again on the next visit; with storage blocked the page still works and shows nothing.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser } from './auth';

let svc: SupabaseClient;
let trimId = '';
const tag = Date.now().toString(36);
const X = { brand: `syn-gc-${tag}`, model: `syn-garage-${tag}`, slug: `syn-e2e-gc-${tag}` };

test.beforeAll(async () => {
  localEnv();
  svc = service();
  await ensureUser('e2e-garage-admin', 'ADMIN');
  const { data: u } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-garage-admin').single();
  const b = await svc.from('brands').insert({ name: `SYNTHETIC ${X.brand}`, name_ko: 'SYNTHETIC 차고 브랜드', slug: X.brand }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: 'SYNTHETIC Garage', model_name_ko: 'SYNTHETIC 차고', slug: X.model }).select('id').single();
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: 'SXG1', slug: X.slug, start_year: 2025, listed_at: new Date().toISOString(), listed_by: u!.id }).select('id').single();
  const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC Base', active: true, powertrain: { fuel: 'gasoline' }, verified_at: '2026-10-01T03:00:00Z' }).select('id').single();
  trimId = t.data!.id;
  expect((await svc.from('trim_price_history').insert({ trim_id: trimId, price: 50_000_000, currency: 'KRW', valid_from: '2026-09-01' })).error).toBeNull();
});

test('first visit shows nothing; after a new official price the next visit lists the change once', async ({ page }) => {
  await page.goto('/discover');
  expect((await page.request.post('/api/v1/garage', { data: { generation: X.slug, surface: 'GARAGE' } })).ok()).toBe(true);
  await page.goto('/garage');
  await expect(page.locator(`[data-pick="${X.slug}"]`)).toBeVisible();
  await page.waitForLoadState('networkidle'); // the snapshot effect has run
  await expect(page.locator('[data-garage-changes]')).toHaveCount(0);

  // a new official price row (0026 closes the old one) and a fresh check date
  expect((await svc.from('trim_price_history').insert({ trim_id: trimId, price: 52_000_000, currency: 'KRW', valid_from: '2026-10-01' })).error).toBeNull();
  await svc.from('trims').update({ verified_at: '2026-10-06T03:00:00Z' }).eq('id', trimId);

  await page.goto('/garage');
  const item = page.locator(`[data-garage-change="${X.slug}"]`);
  await expect(item).toContainText('시작 가격 5,000만 원 → 5,200만 원');
  await expect(item).toContainText('공식 가격 다시 확인 2026.10.06');
  await expect(page.locator('[data-garage-changes]')).not.toContainText(/추천|지금 사|기다리|총점|1위/);

  await page.goto('/garage'); // the snapshot was updated on the previous visit
  await expect(page.locator(`[data-pick="${X.slug}"]`)).toBeVisible();
  await page.waitForLoadState('networkidle'); // the snapshot effect has run
  await expect(page.locator('[data-garage-changes]')).toHaveCount(0);
});

test('blocked browser storage: the garage still renders and shows no change block', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
  await ctx.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/discover');
  expect((await page.request.post('/api/v1/garage', { data: { generation: X.slug, surface: 'GARAGE' } })).ok()).toBe(true);
  await page.goto('/garage');
  await expect(page.locator(`[data-pick="${X.slug}"]`)).toBeVisible();
  await page.waitForLoadState('networkidle'); // the snapshot effect has run
  await expect(page.locator('[data-garage-changes]')).toHaveCount(0);
  expect(errors.filter((m) => /localStorage|blocked/i.test(m))).toEqual([]);
});
