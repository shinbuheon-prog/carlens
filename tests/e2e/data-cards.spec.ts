// S15 E2E (SYNTHETIC data cards): a listed generation with priced trims and checked specs -> /cars/{b}/{m}/cards/*.svg
// answers deterministic cards whose numbers equal v_browse_hub (trim count, range, VAT line, spec values), the PNG
// route answers an image (or redirects to the SVG when the font cannot be loaded), an unlisted model is 404, every
// response is noindex, and the hub shows the "데이터 카드" section with download links. No score word anywhere.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service, signedIn } from '../db/local';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
const tag = Date.now().toString(36);
const C = { brand: `syn-cards-${tag}`, model: `syn-cards-sedan-${tag}`, slug: `syn-cards-${tag}` };
const BANNED = /총점|점수|순위|1위|추천|승자|베스트|가성비|최저가/;
const base = () => `/cars/${C.brand}/${C.model}/cards`;

test.beforeAll(async () => {
  localEnv();
  svc = service();
  const admin = await signedIn('e2e-s15-admin', 'ADMIN');
  const { data: seg } = await svc.from('segments').select('id').limit(1).single();
  const b = await svc.from('brands').insert({ name: `SYNTHETIC ${C.brand}`, name_ko: 'SYNTHETIC 카드 브랜드', slug: C.brand }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, segment_id: seg!.id, model_name: 'SYNTHETIC Cards', model_name_ko: 'SYNTHETIC 카드 세단', slug: C.model }).select('id').single();
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: 'SXC1', slug: C.slug, start_year: 2026, listed_at: new Date().toISOString(), listed_by: admin.uid }).select('id').single();
  // three trims: two VAT-stated gasoline, one NOT_STATED EV → the price card must carry "VAT 표기 없음"
  for (const [n, p, vat, fuel, specs] of [
    ['SYNTHETIC Base', 61_000_000, 'INCLUDED_STATED', 'gasoline', { length_mm: 4_900, width_mm: 1_850, height_mm: 1_450, wheelbase_mm: 2_900, power_ps: 190 }],
    ['SYNTHETIC Top', 75_000_000, 'INCLUDED_STATED', 'gasoline', { length_mm: 4_900, width_mm: 1_850, height_mm: 1_450, wheelbase_mm: 2_900, power_ps: 258 }],
    ['SYNTHETIC EV', 88_000_000, 'NOT_STATED', 'ev', { length_mm: 4_900, width_mm: 1_850, height_mm: 1_450, wheelbase_mm: 2_900, ev_range_km: 420 }],
  ] as const) {
    const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: n, active: true, drivetrain: 'RWD', powertrain: { fuel }, verified_at: new Date().toISOString(), specs, specs_source_url: 'https://specs.example.invalid/syn-cards', specs_checked_at: '2026-10-04T12:00:00+09:00' }).select('id').single();
    await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: p, currency: 'KRW', valid_from: '2026-09-01', vat_status: vat });
  }
});

test('price and spec SVG cards: numbers from v_browse_hub, deterministic, noindex', async ({ request }) => {
  const { data: hub } = await svc.from('v_browse_hub').select('kr_trims').eq('generation_slug', C.slug).single();
  const trims = hub!.kr_trims as { name: string; price: number; vat_status: string }[];
  const price = await request.get(`${base()}/price.svg`);
  expect(price.status()).toBe(200);
  expect(price.headers()['content-type']).toContain('image/svg+xml');
  expect(price.headers()['x-robots-tag']).toBe('noindex');
  const svg = await price.text();
  expect(svg).toContain('6,100만 원'); // hero: lowest official price
  expect(svg).toContain(`6,100만~8,800만 원 · 트림 ${trims.length}개`);
  for (const t of [...trims].sort((a, b) => a.price - b.price)) expect(svg).toContain(`${(t.price / 1_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}백만 원`);
  expect(svg.indexOf('SYNTHETIC Base')).toBeLessThan(svg.indexOf('SYNTHETIC EV')); // ascending
  expect(svg).toContain('VAT 표기 없음');
  expect(svg).toContain('공식 가격표에 VAT 포함이 명시된 가격');
  expect(svg).toContain(`출처: carlens · 127.0.0.1:3000/cars/${C.brand}/${C.model}`);
  expect(svg).not.toMatch(BANNED);
  expect(await (await request.get(`${base()}/price.svg`)).text()).toBe(svg); // same data → same SVG

  const spec = await (await request.get(`${base()}/specs.svg`)).text();
  expect(spec).toContain('전장');
  expect(spec).toContain('4,900 mm');
  expect(spec).toContain('190~258 마력');
  expect(spec).toContain('가솔린 · 전기');
  expect(spec).toContain('제원 확인일 2026-10-04');
  expect(spec).toContain('specs.example.invalid 공식 제원');

  const og = await (await request.get(`${base()}/price.svg?size=og`)).text();
  expect(og).toContain('width="1200" height="630"');

  const png = await request.get(`${base()}/price.png`, { maxRedirects: 0 });
  expect([200, 302]).toContain(png.status()); // 302 only when Google Fonts is unreachable in the test runner
  if (png.status() === 200) expect(png.headers()['content-type']).toContain('image/png');
  else expect(png.headers()['location']).toContain('/cards/price.svg');
});

test('unlisted model and unknown card are 404 with noindex', async ({ request }) => {
  for (const path of [`/cars/${C.brand}/no-such-model/cards/price.svg`, `${base()}/price-9.svg`, `${base()}/photo.png`, `${base()}/price.gif`]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
    expect(res.headers()['x-robots-tag']).toBe('noindex');
  }
});

test('the hub shows the 데이터 카드 section with both cards and download links; no score word', async ({ page }) => {
  await page.goto(`/cars/${C.brand}/${C.model}`);
  const section = page.locator('[data-data-cards]');
  await expect(section).toBeVisible();
  await expect(section.locator('[data-data-card]')).toHaveCount(2);
  await expect(section.locator('[data-card-thumb="price"]')).toHaveAttribute('src', `${base()}/price.svg`);
  await expect(section.locator('[data-card-download="price"]')).toHaveAttribute('download', `${C.brand}-${C.model}-price.png`);
  await expect(section.locator('[data-card-download="specs"]')).toHaveAttribute('download', `${C.brand}-${C.model}-specs.png`);
  await expect(section).toContainText('출처와 확인일은 카드 안에 있습니다');
  await expect(page.locator('body')).not.toContainText(BANNED);
});
