// G1-5c E2E (00 D-117, SYNTHETIC data): /sources shows only rights-confirmed, link-checked sources with the D-117 fields,
// filters by car and country, shows the request address (no form), has no ad / score / rank wording, fits a phone
// screen, and is not in the sitemap. The shared local DB is never reset: only rows created here are touched, and the
// sources are set to RESTRICTED afterwards so they leave the public view.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { forceContentStatus, localEnv, service, signedIn, sqlLocal } from '../db/local';
import { hasPublishedContent } from '../../apps/web/src/lib/public/sources';

test.describe.configure({ mode: 'serial' });
const tag = Date.now().toString(36);
const URLS = {
  a: `https://pub-a-${tag}.example.invalid/review`,
  b: `https://pub-b-${tag}.example.invalid/review`,
  c: `https://pub-c-${tag}.example.invalid/review`,
  restricted: `https://pub-r-${tag}.example.invalid/review`,
};
const GEN = { a: `syn-src-a-${tag}`, b: `syn-src-b-${tag}` };
let svc: SupabaseClient;
let contentId: string;
const sourceIds: string[] = [];

test.beforeAll(async () => {
  test.setTimeout(120_000);
  localEnv();
  svc = service();
  const admin = await signedIn('e2e-g15c-admin', 'ADMIN');
  const { data: seg } = await svc.from('segments').select('id').limit(1).single();
  const gens: Record<string, string> = {};
  for (const [k, slug] of Object.entries(GEN)) {
    const b = await svc.from('brands').insert({ name: `SYNTHETIC brand ${k}`, name_ko: `SYNTHETIC 브랜드${k.toUpperCase()}`, slug: `syn-srcb-${k}-${tag}` }).select('id').single();
    const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, segment_id: seg!.id, model_name: `SYNTHETIC model ${k}`, model_name_ko: `SYNTHETIC 모델${k.toUpperCase()}`, slug: `syn-srcm-${k}-${tag}` }).select('id').single();
    const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code: `S${k.toUpperCase()}1`, slug, start_year: 2024, listed_at: new Date().toISOString(), listed_by: admin.uid }).select('id').single();
    gens[k] = g.data!.id as string;
    const t = await svc.from('trims').insert({ generation_id: g.data!.id, market_code: 'KR', name: 'SYNTHETIC Base', active: true, powertrain: { fuel: 'gasoline' }, verified_at: new Date().toISOString() }).select('id').single();
    await svc.from('trim_price_history').insert({ trim_id: t.data!.id, price: 60_000_000, currency: 'KRW', valid_from: '2026-09-01' });
  }
  // at least one PUBLISHED content must exist for the page to open; this one is ours and goes back to DRAFT afterwards
  const c = await svc.from('contents').insert({ page_type: 'VEHICLE_HUB', generation_ids: [gens.a], slug: `syn-src-hub-${tag}`, canonical_path: `/cars/syn-src-${tag}/hub`, title: 'SYNTHETIC 출처 화면용', body: { sections: [] } }).select('id').single();
  contentId = c.data!.id as string;
  forceContentStatus(contentId, 'PUBLISHED');

  const rows = [
    { key: 'a', url: URLS.a, publisher: `SYNTHETIC 매체A ${tag}`, country: 'US', title: 'SYNTHETIC review A', at: '2026-03-01', gen: GEN.a, rights: 'LINK_ONLY' },
    { key: 'b', url: URLS.b, publisher: `SYNTHETIC 매체B ${tag}`, country: 'KR', title: 'SYNTHETIC review B', at: '2026-04-01', gen: GEN.b, rights: 'LICENSED' },
    { key: 'c', url: URLS.c, publisher: `SYNTHETIC 매체C ${tag}`, country: 'US', title: 'SYNTHETIC review C (no car)', at: '2026-02-01', gen: null, rights: 'LINK_ONLY' },
    { key: 'r', url: URLS.restricted, publisher: `SYNTHETIC 제외 ${tag}`, country: 'US', title: 'SYNTHETIC restricted', at: '2026-05-01', gen: GEN.a, rights: 'RESTRICTED' },
  ];
  for (const r of rows) {
    const ins = await svc.from('sources').insert({ source_type: 'ARTICLE', canonical_url: r.url, url_hash: `syn-g15c-${r.key}-${tag}`, ingestion_method: 'ARTICLE', rights_status: 'UNKNOWN', publisher: r.publisher, country_code: r.country, title: r.title, published_at: r.at, metadata: r.gen ? { generation_slug: r.gen } : null }).select('id').single();
    if (ins.error) throw ins.error;
    const id = ins.data!.id as string;
    sourceIds.push(id);
    sqlLocal(`begin; set local carlens.in_transition = 'on'; update sources set status = 'RIGHTS_CHECK' where id = '${id}'; commit;`);
    await svc.from('sources').update({ rights_status: r.rights }).eq('id', id);
    const chk = await svc.from('source_link_checks').insert({ run_id: crypto.randomUUID(), url: r.url, kinds: ['REVIEW_SOURCE'], outcome: 'OK', method: 'HEAD' });
    if (chk.error) throw chk.error;
  }
});

test.afterAll(async () => {
  for (const id of sourceIds) await svc.from('sources').update({ rights_status: 'RESTRICTED' }).eq('id', id);
  if (contentId) forceContentStatus(contentId, 'DRAFT');
});

const BANNED = /추천|1위|최고|총점|순위|승자|점수|문제\s?없음|법률\s*(확인|검토)|광고/;

test('lists only confirmed sources with D-117 fields, safe links, request address and no form', async ({ page }) => {
  await page.goto('/sources');
  await expect(page.locator('[data-sources-page] h1')).toHaveText('참고한 출처');
  for (const k of ['a', 'b', 'c']) await expect(page.locator('[data-source-row]', { hasText: `매체${k.toUpperCase()} ${tag}` })).toHaveCount(1);
  await expect(page.locator('[data-source-row]', { hasText: '제외' })).toHaveCount(0);
  const rowA = page.locator('[data-source-row]', { hasText: `매체A ${tag}` });
  await expect(rowA).toContainText('SYNTHETIC review A');
  await expect(rowA).toContainText('미국');
  await expect(rowA).toContainText('2026-03-01');
  await expect(rowA).toContainText('관련 차종');
  await expect(rowA).toContainText('SYNTHETIC 브랜드A');
  const link = rowA.locator('[data-source-link]');
  await expect(link).toHaveAttribute('href', URLS.a);
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toHaveAttribute('target', '_blank');
  // newest first
  const order = await page.locator('[data-source-publisher]').allTextContents();
  const mine = order.filter((t) => t.includes(tag));
  expect(mine.map((t) => t.replace(` ${tag}`, ''))).toEqual(['SYNTHETIC 매체B', 'SYNTHETIC 매체A', 'SYNTHETIC 매체C']);
  // request address shown as text and mailto, no form that collects anything (the filter is a GET form of two selects)
  await expect(page.locator('[data-sources-request]')).toContainText('carlens.partners@gmail.com');
  await expect(page.locator('[data-sources-request] a')).toHaveAttribute('href', 'mailto:carlens.partners@gmail.com');
  await expect(page.locator('main input:not([type=hidden]), main textarea')).toHaveCount(0);
  await expect(page.locator('form[method="post" i]')).toHaveCount(0);
  // wording: no ad / score / rank / legal-clearance claims (the header link "제휴·광고 문의" sits outside <main>)
  expect(await page.locator('main').innerText()).not.toMatch(BANNED);
  await expect(page.locator('main [data-ad-slot], main [data-ad]')).toHaveCount(0);
});

test('filters by car and by country, and says so when nothing matches', async ({ page }) => {
  await page.goto('/sources');
  await page.locator('select[name="car"]').selectOption(GEN.a);
  await page.getByRole('button', { name: '보기' }).click();
  await expect(page).toHaveURL(new RegExp(`car=${GEN.a}`));
  await expect(page.locator('[data-source-row]', { hasText: tag })).toHaveCount(1);
  await expect(page.locator('[data-source-row]', { hasText: `매체A ${tag}` })).toHaveCount(1);
  await page.goto('/sources?country=KR');
  await expect(page.locator('[data-source-row]', { hasText: `매체B ${tag}` })).toHaveCount(1);
  await expect(page.locator('[data-source-row]', { hasText: `매체A ${tag}` })).toHaveCount(0);
  await page.goto(`/sources?car=${GEN.b}&country=US`);
  await expect(page.locator('[data-sources-empty]')).toContainText('조건에 맞는 출처가 없습니다');
});

test('switching a source to RESTRICTED removes it at once', async ({ page }) => {
  await svc.from('sources').update({ rights_status: 'RESTRICTED' }).eq('id', sourceIds[2]!);
  await page.goto('/sources');
  await expect(page.locator('[data-source-row]', { hasText: `매체C ${tag}` })).toHaveCount(0);
  await expect(page.locator('[data-source-row]', { hasText: `매체A ${tag}` })).toHaveCount(1);
});

test('fits a phone screen: no horizontal scroll, tap targets at least 44px', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:3000', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('/sources');
  await expect(page.locator('[data-source-row]', { hasText: `매체A ${tag}` })).toBeVisible();
  const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  expect(overflow, `page is ${overflow}px wider than the screen`).toBeLessThanOrEqual(0);
  const box = await page.locator('[data-source-row]', { hasText: `매체A ${tag}` }).locator('[data-source-link]').boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  for (const sel of ['select[name="car"]', 'select[name="country"]']) expect((await page.locator(sel).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await ctx.close();
});

test('not in the sitemap; the page closes when no content is published (gate logic)', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).not.toContain('/sources');
  // /sources calls notFound() when hasPublishedContent() is false. The shared DB holds other published contents, so the
  // gate is checked on the function with a stub instead of un-publishing them.
  const stub = (count: number | null) => ({ from: () => ({ select: async () => ({ count, error: null }) }) }) as unknown as SupabaseClient;
  expect(await hasPublishedContent(stub(0))).toBe(false);
  expect(await hasPublishedContent(stub(null))).toBe(false);
  expect(await hasPublishedContent(stub(1))).toBe(true);
});

test('header and footer link to /sources while a content is published, on desktop; a phone gets the footer link', async ({ page, browser }) => {
  await page.goto('/discover');
  await expect(page.locator('[data-nav-sources]')).toHaveAttribute('href', '/sources');
  await expect(page.locator('[data-sources-link]')).toHaveAttribute('href', '/sources');
  await page.locator('[data-nav-sources]').click();
  await expect(page).toHaveURL(/\/sources$/);
  await expect(page.locator('[data-nav-sources]')).toHaveAttribute('aria-current', 'page');
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:3000', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const m = await ctx.newPage();
  await m.goto('/discover');
  // a phone has no room for another header item: the footer link carries it and the header stays inside the screen
  await expect(m.locator('[data-nav-sources]')).toBeHidden();
  await expect(m.locator('[data-sources-link]')).toBeVisible();
  expect(await m.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth')).toBeLessThanOrEqual(0);
  expect((await m.locator('[data-sources-link]').boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await m.locator('[data-sources-link]').click();
  await expect(m).toHaveURL(/\/sources$/);
  await ctx.close();
});
