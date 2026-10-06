// Track G · G2-2 (SYNTHETIC generations): the hub lists the official price periods of a trim whose price changed
// (closed period with its end date, then the current one, source link); a hub whose prices never changed says
// "변경 이력 없음 · 확인 <date>". No forecast or score words.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const A = { brand: `syn-ph-${tag}`, model: `syn-changed-${tag}`, slug: `syn-e2e-ph-a-${tag}` };
const B = { brand: `syn-ph-${tag}`, model: `syn-steady-${tag}`, slug: `syn-e2e-ph-b-${tag}` };

test.beforeAll(async () => {
  localEnv();
  svc = service();
  await ensureUser('e2e-history-admin', 'ADMIN');
  const { data: u } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-history-admin').single();
  const b = await svc.from('brands').insert({ name: `SYNTHETIC ${A.brand}`, name_ko: 'SYNTHETIC 가격 브랜드', slug: A.brand }).select('id').single();
  const src = await svc.from('sources').insert({ canonical_url: `https://price-list.example.invalid/hist-${tag}.pdf`, url_hash: `syn-ph-${tag}`, source_type: 'OFFICIAL', publisher: 'SYNTHETIC OEM', title: 'SYNTHETIC price list', ingestion_method: 'MANUAL_NOTE', rights_status: 'LINK_ONLY' }).select('id').single();
  expect(src.error).toBeNull();
  for (const [x, prices] of [[A, [['2026-09-01', 50_000_000], ['2026-10-01', 51_500_000]]], [B, [['2026-09-01', 60_000_000]]]] as const) {
    const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: `SYNTHETIC ${x.model}`, model_name_ko: 'SYNTHETIC 가격', slug: x.model }).select('id').single();
    const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: 'SXP1', slug: x.slug, start_year: 2025, listed_at: new Date().toISOString(), listed_by: u!.id }).select('id').single();
    const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC Base', active: true, powertrain: { fuel: 'gasoline' }, verified_at: '2026-10-02T03:00:00Z', official_source_id: src.data?.id ?? null }).select('id').single();
    for (const [from, price] of prices) expect((await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price, currency: 'KRW', valid_from: from, verified_at: '2026-10-02T03:00:00Z' })).error).toBeNull();
  }
});

test('a changed price is listed period by period; an unchanged one says 변경 이력 없음 with the check date', async ({ page }) => {
  await page.goto(`/cars/${A.brand}/${A.model}`);
  const table = page.locator('[data-price-history-table]');
  await expect(table).toBeVisible();
  await expect(table.locator('[data-price-period="closed"]')).toContainText('2026.09.01 ~ 2026.09.30');
  await expect(table.locator('[data-price-period="closed"]')).toContainText('50,000,000원');
  await expect(table.locator('[data-price-period="current"]')).toContainText('2026.10.01 ~ 현재');
  await expect(table.locator('[data-price-period="current"]')).toContainText('51,500,000원');
  await expect(table.locator('[data-price-period="current"] a')).toHaveAttribute('href', `https://price-list.example.invalid/hist-${tag}.pdf`);
  await expect(page.locator('[data-price-history]')).not.toContainText(/예측|추천|지금 사|기다리|총점|1위/);

  await page.goto(`/cars/${B.brand}/${B.model}`);
  await expect(page.locator('[data-price-history-none]')).toHaveText(/^변경 이력 없음 · 확인 2026\. 10\. 02\.?$/);
  await expect(page.locator('[data-price-history-table]')).toHaveCount(0);
});
