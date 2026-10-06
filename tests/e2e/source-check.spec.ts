// 00 D-112 SOURCE_LINK_LIVENESS (SYNTHETIC generation): a specs source whose latest check FAILED shows "출처 확인 중"
// next to the specs source link on the hub; a newer UNVERIFIED (site refused an automated check) or OK result removes it.
// The page reads v_source_link_status only; no outbound request is made by the page.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const X = { brand: `syn-lk-${tag}`, model: `syn-link-${tag}`, slug: `syn-e2e-link-${tag}` };
const SPECS = `https://specs.example.invalid/syn-link-${tag}`;

test.beforeAll(async () => {
  localEnv();
  svc = service();
  await ensureUser('e2e-links-admin', 'ADMIN');
  const { data: u } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-links-admin').single();
  const b = await svc.from('brands').insert({ name: `SYNTHETIC ${X.brand}`, name_ko: 'SYNTHETIC 링크 브랜드', slug: X.brand }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: 'SYNTHETIC Link', model_name_ko: 'SYNTHETIC 링크', slug: X.model }).select('id').single();
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: 'SXL1', slug: X.slug, start_year: 2025, listed_at: new Date().toISOString(), listed_by: u!.id }).select('id').single();
  const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC Base', active: true, drivetrain: 'RWD', powertrain: { fuel: 'gasoline' }, verified_at: new Date().toISOString(),
    specs: { length_mm: 4_800, power_ps: 200 }, specs_source_url: SPECS, specs_checked_at: new Date().toISOString() }).select('id').single();
  expect((await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: 55_000_000, currency: 'KRW', valid_from: '2026-09-01' })).error).toBeNull();
});

async function record(outcome: 'OK' | 'FAILED' | 'UNVERIFIED', status: number) {
  expect((await svc.from('source_link_checks').insert({ run_id: crypto.randomUUID(), url: SPECS, kinds: ['SPECS'], outcome, method: 'GET', http_status: status })).error).toBeNull();
}

test('a FAILED specs source shows 출처 확인 중; a newer UNVERIFIED or OK result clears it', async ({ page }) => {
  test.setTimeout(120_000);
  const hub = `/cars/${X.brand}/${X.model}`;
  await page.goto(hub);
  await expect(page.locator('[data-spec-source]').first()).toBeVisible();
  await expect(page.locator('[data-source-checking]')).toHaveCount(0);

  await record('FAILED', 404);
  await page.goto(hub);
  await expect(page.locator('[data-source-checking]')).toHaveCount(1);
  await expect(page.locator('[data-source-checking]')).toHaveText('출처 확인 중');

  await record('UNVERIFIED', 403); // bot protection says nothing about the page
  await page.goto(hub);
  await expect(page.locator('[data-source-checking]')).toHaveCount(0);

  await record('FAILED', 410);
  await record('OK', 200);
  await page.goto(hub);
  await expect(page.locator('[data-source-checking]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
});
