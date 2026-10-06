/// <reference lib="dom" /> // page.evaluate callbacks run in the browser
// Session 13 E2E (Phase 2 browse, SYNTHETIC data): ADMIN lists two generations in /admin/catalog, an editor checks a
// photo -> /discover shows both cards (filters, counts) -> hub with photo credit, price ladder and next car -> ♡ save ->
// /garage keeps it after reload -> pick two, side by side (no winner) -> events recorded. No score anywhere.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser, loginViaMagicLink } from './auth';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
const tag = Date.now().toString(36);
const A = { brand: `syn-ea-${tag}`, model: `syn-sedan-${tag}`, slug: `syn-e2e-a-${tag}` };
const B = { brand: `syn-eb-${tag}`, model: `syn-suv-${tag}`, slug: `syn-e2e-b-${tag}` };

test.beforeAll(async () => {
  localEnv();
  svc = service();
  const { data: seg } = await svc.from('segments').select('id').limit(1).single();
  for (const [x, body, price] of [[A, 'SEDAN', 61_000_000], [B, 'SUV', 98_000_000]] as const) {
    const b = await svc.from('brands').insert({ name: `SYNTHETIC ${x.brand}`, name_ko: `SYNTHETIC 브랜드 ${x === A ? 'A' : 'B'}`, slug: x.brand,
      ...(x === A ? { test_drive_url: 'https://test-drive.example.invalid/syn', test_drive_checked_at: new Date().toISOString() } : {}) }).select('id').single();
    const s = await svc.from('segments').insert({ code: `SYN_${x.slug.toUpperCase().replace(/-/g, '_')}`, name_ko: 'SYNTHETIC 차급', body_type: body }).select('id').single();
    const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, segment_id: s.data?.id ?? seg?.id, model_name: `SYNTHETIC ${body}`, model_name_ko: `SYNTHETIC ${body === 'SUV' ? 'SUV' : '세단'}`, slug: x.model }).select('id').single();
    const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: x === A ? 'SXA1' : 'SXB1', slug: x.slug, start_year: 2024 }).select('id').single();
    for (const [n, p, d] of [['SYNTHETIC Base', price, 'RWD'], ['SYNTHETIC Top', price + 14_000_000, 'AWD']] as const) {
      const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: n, active: true, drivetrain: d, powertrain: { fuel: 'gasoline' }, verified_at: new Date().toISOString(), ...(x === A ? { specs: { length_mm: 4_900, power_ps: d === 'RWD' ? 190 : 258 }, specs_source_url: 'https://specs.example.invalid/syn', specs_checked_at: new Date().toISOString() } : {}) }).select('id').single();
      await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: p, currency: 'KRW', valid_from: '2026-09-01' });
    }
    const im = await svc.from('vehicle_images').insert({ generation_id: g.data!.id, image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC-not-a-real-file.jpg', source_page_url: `https://commons.wikimedia.org/wiki/File:SYNTHETIC_${x.slug}.jpg`, license: 'CC BY-SA 4.0', author: 'SYNTHETIC Author', retrieved_at: '2026-10-04' }).select('id').single();
    // D-97: these synthetic photos count as plate-checked (a recorded successful detection, no model call in E2E)
    await svc.from('workflow_runs').insert({ job_type: 'PLATE_DETECT', entity_type: 'vehicle_image', entity_id: im.data!.id, actor_type: 'SERVICE_AGENT', status: 'SUCCEEDED', prompt_version: 'plate_detector@1.0.0', metrics: { synthetic: true } });
  }
  const ids = await svc.from('generations').select('id,slug').in('slug', [A.slug, B.slug]);
  const id = (s: string) => ids.data!.find((g) => g.slug === s)!.id;
  await svc.from('discovery_edges').insert({ from_generation_id: id(A.slug), to_generation_id: id(B.slug), edge_type: 'PRICE_NEIGHBOR' });
});

test('admin lists both, editor checks a photo; the browse flow saves to the garage and compares side by side', async ({ browser }) => {
  test.setTimeout(240_000);
  const adminPage = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(adminPage, await ensureUser('e2e-s13-admin', 'ADMIN'), '/admin/catalog');
  for (const s of [A.slug, B.slug]) {
    await adminPage.locator(`[data-listing="${s}"]`).click();
    await expect(adminPage.locator(`[data-listing="${s}"]`)).toHaveText(/공개 중/);
  }
  await adminPage.goto(`/admin/catalog?gen=${A.slug}`);
  await adminPage.locator('[data-photo-check]').first().click();
  await expect(adminPage.locator('[data-photo-check]').first()).toHaveText(/확인함 · 취소/);

  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
  const page = await ctx.newPage();
  // ISR: /discover may be cached for an hour; the listing API revalidates it, the dev server renders fresh anyway
  await page.goto('/');
  await expect(page).toHaveURL(/\/discover$/);
  await expect(page.locator(`[data-card="${A.slug}"]`)).toBeVisible();
  await expect(page.locator(`[data-card="${B.slug}"]`)).toBeVisible();
  await expect(page.locator(`[data-card="${A.slug}"]`)).toContainText('6,100만~7,500만 원');
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  // proof numbers below their floor are hidden (a handful of checked photos would read as "empty")
  const { count: checkedPhotos } = await svc.from('v_vehicle_images').select('image_id', { count: 'exact', head: true });
  if ((checkedPhotos ?? 0) < 20) await expect(page.locator('[data-discover-proof]')).not.toContainText('출처 확인 사진');
  // D-96: listed hubs are in the sitemap
  const sitemap = await (await page.request.get('/sitemap.xml')).text();
  expect(sitemap).toContain(`/cars/${A.brand}/${A.model}`);
  expect(sitemap).toContain('/discover');
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toContain('/discover/share-card.png');
  await page.getByRole('button', { name: /^SUV/ }).click();
  await expect(page.locator(`[data-card="${A.slug}"]`)).toHaveCount(0);
  await page.getByRole('button', { name: /^SUV/ }).click();

  await page.locator(`[data-card="${A.slug}"] a`).first().click();
  await expect(page.locator(`[data-browse-hub="${A.slug}"]`)).toBeVisible();
  await expect(page.locator('[data-photo-credit]')).toContainText('SYNTHETIC Author');
  await expect(page.locator('[data-photo-credit]')).toContainText('CC BY-SA 4.0');
  // D-92: the brand's own test-drive page, link only
  await expect(page.locator(`[data-test-drive="${A.brand}"]`)).toHaveAttribute('href', 'https://test-drive.example.invalid/syn');
  await expect(page.locator('[data-trim-table] tbody tr')).toHaveCount(2);
  // share preview: a listed hub without published review intelligence gets its own 1200×630 card (PNG)
  const og = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toContain(`/cars/${A.brand}/${A.model}/share-card.png`);
  const card = await page.request.get(`/cars/${A.brand}/${A.model}/share-card.png`);
  expect(card.status()).toBe(200);
  expect(card.headers()['content-type']).toContain('image/png');
  // structured data: breadcrumbs only (no rating, review or offer markup)
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(ld).toContain('BreadcrumbList');
  expect(ld).not.toMatch(/AggregateRating|"Review"|"Offer"/);
  // tap targets: the header menu is at least 44 px tall
  expect((await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '구경하기' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator(`[data-next-car="${B.slug}"]`)).toContainText('비슷한 가격대');
  await expect(page.locator(`[data-next-car="${B.slug}"] [data-silhouette="SUV"]`)).toBeVisible(); // same illustration as /discover
  await page.getByRole('button', { name: /Garage에 저장/ }).first().click();
  await expect(page.locator('[data-garage-count]')).toHaveText('1');

  await page.locator(`[data-next-car="${B.slug}"]`).click();
  await expect(page.locator(`[data-browse-hub="${B.slug}"]`)).toBeVisible();
  await expect(page.locator('[data-test-drive]')).toHaveCount(0); // brand B has no checked link
  await page.getByRole('button', { name: /Garage에 저장/ }).first().click();
  await expect(page.locator('[data-garage-count]')).toHaveText('2');

  await page.goto('/garage');
  await page.reload();
  await expect(page.locator(`[data-card="${A.slug}"]`)).toBeVisible();
  await page.locator(`[data-pick="${A.slug}"]`).check();
  await page.locator(`[data-pick="${B.slug}"]`).check();
  await page.getByRole('link', { name: '나란히 보기' }).click();
  await expect(page.locator('[data-side-by-side]')).toContainText('6,100만~7,500만 원');
  await expect(page.locator('[data-side-by-side]')).toContainText('9,800만~1억 1,200만 원');
  await expect(page.locator('#side-by-side')).toContainText('어느 차가 낫다고 표시하지 않습니다');
  // official facts side by side (D-93): ranges as stated, '—' where a car states nothing; no "better" marks
  const sbs = page.locator('[data-side-by-side]');
  await expect(sbs.locator('tr', { hasText: '구동' })).toContainText('AWD · RWD');
  await expect(sbs.locator('tr', { hasText: '전장' })).toContainText('4,900 mm');
  await expect(sbs.locator('tr', { hasText: '최고 출력' })).toContainText('190~258 마력');
  await expect(sbs.locator('tr', { hasText: '최고 출력' })).toContainText('—');
  await expect(sbs).not.toContainText(/더 (크|빠르|좋)|우세|추천/);

  const sid = (await ctx.cookies()).find((c) => c.name === 'cl_sid')?.value;
  await expect.poll(async () => {
    const { data } = await svc.from('analytics_events').select('event_name').eq('session_id', sid!);
    return [...new Set((data ?? []).map((e) => e.event_name))].sort();
  }, { timeout: 15_000 }).toEqual(expect.arrayContaining(['DISCOVER_VIEW', 'GARAGE_COMPARE_START', 'GARAGE_VIEW', 'NEXT_CAR_CLICK', 'SAVE', 'VEHICLE_OPEN']));
});

test('phone width: the full grid is a list (thumbnail left), filter chips swipe on one line, the page never scrolls sideways', async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000', viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('/discover');
  const card = page.locator(`[data-grid] [data-card="${A.slug}"]`);
  await expect(card).toBeVisible();
  const box = (await card.boundingBox())!;
  const thumb = (await card.locator('a > div').first().boundingBox())!;
  expect(thumb.width).toBeLessThan(box.width * 0.5);
  expect(box.height).toBeLessThan(220);
  const brands = page.getByRole('group', { name: '브랜드' });
  expect(await brands.evaluate((e) => getComputedStyle(e).flexWrap)).toBe('nowrap');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await page.getByRole('group', { name: '차체' }).getByRole('button', { name: /^SUV/ }).click();
  await page.locator('[data-filter-reset]').click();
  await expect(page.locator('[data-filter-reset]')).toHaveCount(0);
});

test('unknown pages answer 404 in Korean with a way back; the site has an icon', async ({ page }) => {
  const r = await page.goto('http://127.0.0.1:3000/cars/syn-nope/syn-nope');
  expect(r!.status()).toBe(404);
  await expect(page.locator('[data-not-found]')).toContainText('찾는 페이지가 없습니다');
  await expect(page.getByRole('link', { name: '구경하기로 가기' })).toHaveAttribute('href', '/discover');
  await page.goto('http://127.0.0.1:3000/discover');
  await expect(page.locator('link[rel="icon"]')).toHaveCount(1);
});

test('anon cannot reach the catalog desk or the listing API; garage API works without login', async ({ request }) => {
  expect((await request.post('http://127.0.0.1:3000/api/v1/admin/catalog/listing', { data: { generation: A.slug, listed: false } })).status()).toBe(401);
  const r = await request.get('http://127.0.0.1:3000/api/v1/garage');
  expect(r.status()).toBe(200);
  expect(await r.json()).toEqual({ generations: [] });
});

test('bulk listing asks for confirmation in the page and can be cancelled (D-88)', async ({ browser }) => {
  const adminPage = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(adminPage, await ensureUser('e2e-s13-admin', 'ADMIN'), '/admin/catalog');
  const bulk = adminPage.locator('[data-bulk-listing]');
  await expect(bulk).toBeVisible();
  const before = await adminPage.locator('[data-listing]', { hasText: '공개 중' }).count();
  await bulk.locator('[data-bulk-start]').click();
  await expect(bulk).toContainText('내 이름으로 공개합니다');
  await bulk.getByRole('button', { name: '취소' }).click();
  await expect(bulk.locator('[data-bulk-start]')).toBeVisible();
  expect(await adminPage.locator('[data-listing]', { hasText: '공개 중' }).count()).toBe(before);
});

test('review sheet: the editor unticks everything, picks one generation, confirms; only those photos become checked (D-83)', async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  const editor = await ensureUser('e2e-sheet-editor', 'EDITOR');
  await loginViaMagicLink(page, editor, '/admin/catalog/review');
  const group = page.locator(`[data-review-group="${B.slug}"]`);
  await expect(group).toBeVisible();
  // quick mode: one photo per generation (the card photo); toggling resets the selection
  await page.locator('[data-hero-only]').click();
  await expect(page.locator('[data-hero-only]')).toHaveAttribute('aria-pressed', 'true');
  await expect(group.locator('[data-review-photo]')).toHaveCount(1);
  for (const g of await page.locator('[data-review-group]').all()) await expect(g.locator('[data-review-photo]')).toHaveCount(1);
  await page.locator('[data-hero-only]').click();
  await page.getByRole('button', { name: '전체 해제' }).click();
  await group.getByRole('button', { name: '이 차종 모두 선택' }).click();
  await page.locator('[data-review-start]').click();
  await page.locator('[data-review-confirm]').click();
  await expect(page.getByRole('status')).toContainText(/확인 1장/, { timeout: 60_000 });
  await page.reload(); // the sheet refreshes itself; reload so a slow dev server cannot race the check
  await expect(group).toHaveCount(0);
  const { data } = await svc.from('vehicle_images').select('human_checked,checked_by,generations!inner(slug)').eq('generations.slug', B.slug);
  expect(data!.map((r) => r.human_checked)).toEqual([true]);
  expect(data![0]!.checked_by).toBeTruthy();
});

test('brand page lists the listed cars of the brand with official prices and its test-drive link; hub links to it; sitemap has it', async ({ page }) => {
  await page.goto(`http://127.0.0.1:3000/cars/${A.brand}/${A.model}`);
  await page.locator('[data-brand-link]').click();
  await expect(page).toHaveURL(new RegExp(`/cars/${A.brand}$`));
  await expect(page.locator(`[data-brand-page="${A.brand}"]`)).toBeVisible();
  await expect(page.locator('[data-brand-facts]')).toContainText('6,100만~7,500만 원');
  await expect(page.locator(`[data-card="${A.slug}"]`)).toBeVisible();
  await expect(page.locator(`[data-card="${B.slug}"]`)).toHaveCount(0); // other brand
  await expect(page.locator(`[data-test-drive="${A.brand}"]`)).toHaveAttribute('href', 'https://test-drive.example.invalid/syn');
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  expect((await page.request.get('http://127.0.0.1:3000/cars/syn-no-such-brand')).status()).toBe(404);
  expect(await (await page.request.get('http://127.0.0.1:3000/sitemap.xml')).text()).toContain(`/cars/${A.brand}<`);
});

test('theme pages: fixed URL per rule, starting-price order stated, other themes linked; /discover rows link to them; unknown theme 404', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/discover');
  const more = page.locator('[data-theme-link="suv-u10"]');
  if (await more.count()) await expect(more).toHaveAttribute('href', '/discover/suv-under-100m');
  await page.goto('http://127.0.0.1:3000/discover/suv-under-100m');
  await expect(page.locator('[data-theme-page="suv-under-100m"]')).toBeVisible();
  await expect(page.locator('[data-theme-rule]')).toContainText('순위가 아닙니다');
  await expect(page.locator(`[data-row-card="suv-u10:${B.slug}"]`)).toBeVisible(); // SUV, 9,800만 원
  await expect(page.locator(`[data-row-card="suv-u10:${A.slug}"]`)).toHaveCount(0); // a sedan
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain('BreadcrumbList');
  expect((await page.request.get('http://127.0.0.1:3000/discover/no-such-theme')).status()).toBe(404);
});

test('partners page: reachable from the footer, states the fixed rules, no form, contact address or a pending note; in the sitemap', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/discover');
  await page.locator('[data-partners-link]').click();
  await expect(page).toHaveURL(/\/partners$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('carlens와 함께하기');
  await expect(page.locator('[data-partner-rules]')).toContainText('점수·순위를 매기지 않으며');
  await expect(page.locator('main form, main input, main textarea')).toHaveCount(0); // no personal data collected here
  await expect(page.locator('[data-partner-email], [data-partner-email-pending]')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  expect(await (await page.request.get('http://127.0.0.1:3000/sitemap.xml')).text()).toContain('/partners<');
});

test('D-97 fail-safe: a photo whose plates were never handled cannot be checked (stays private)', async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(page, await ensureUser('e2e-s13-admin', 'ADMIN'), '/admin/catalog');
  const { data: g } = await svc.from('generations').select('id').eq('slug', A.slug).single();
  const im = await svc.from('vehicle_images').insert({ generation_id: g!.id, image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/SYNTHETIC-unhandled.jpg', source_page_url: `https://commons.wikimedia.org/wiki/File:SYNTHETIC_unhandled_${tag}.jpg`, license: 'CC BY-SA 4.0', retrieved_at: '2026-10-05' }).select('id').single();
  const id = im.data!.id as string;
  const r = await page.request.post(`/api/v1/admin/catalog/images/${id}/check`, { data: { checked: true } });
  expect([409, 503]).toContain(r.status()); // detector not configured, or it could not read the photo
  const bulk = await (await page.request.post('/api/v1/admin/catalog/images/check-bulk', { data: { ids: [id] } })).json();
  expect(bulk.checked).toBe(0);
  const { data: row } = await svc.from('vehicle_images').select('human_checked').eq('id', id).single();
  expect(row!.human_checked).toBe(false);
  expect((await svc.from('v_vehicle_images').select('image_id').eq('image_id', id)).data).toEqual([]);
});

test('entry points: header links to brands and partnerships; /cars lists brands in 가나다 order and links to brand pages; /discover shortcuts', async ({ page }) => {
  await page.goto('http://127.0.0.1:3000/discover');
  await expect(page.locator('[data-discover-shortcuts] a[href="/cars"]')).toBeVisible();
  await expect(page.locator('[data-nav-partners]')).toHaveAttribute('href', '/partners');
  await page.locator('[data-nav-brands]').click();
  await expect(page).toHaveURL(/\/cars$/);
  const names = await page.locator('[data-brand-card] .text-lg').allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'ko')));
  await page.locator(`[data-brand-card="${A.brand}"]`).click();
  await expect(page.locator(`[data-brand-page="${A.brand}"]`)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
});
