// Session 7 E2E: release tests 10 (unpublished -> 404 without preview; preview -> noindex), 11 (reverse slug 301),
// 12 (weights reorder only, no total score), public API from v_* views, sitemap with PUBLISHED pages only,
// hub and global-reviews SSR. Data: SYNTHETIC reviews (mock LLM) on g60 / w214; contents rows are SYNTHETIC.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, forceContentStatus, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { recomputeGeneration } from '../../packages/consensus/src/recompute';
import { ensureUser, loginViaMagicLink } from './auth';

const PATHS = { compare: '/compare/g60-vs-w214', hub: '/cars/bmw/5-series', global: '/cars/bmw/5-series/global-reviews', hubW: '/cars/mercedes-benz/e-class' };
test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
const content: Record<string, string> = {};

test.beforeAll(async () => {
  test.setTimeout(240_000);
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  svc = service();
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const tag = Date.now().toString(36);
  // approved claims on both generations, then fresh snapshots
  for (const i of [0, 1, 2, 3]) {
    const ex = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[i]!, `e2e7-${tag}-${i}`), data.uid);
    const { data: cl } = await svc.from('claims').select('id').eq('review_id', (ex as { review_id: string }).review_id);
    for (const c of cl!) await decideClaim(data.client, svc, data.uid, c.id, 'APPROVED', null);
  }
  const { data: gens } = await svc.from('generations').select('id,slug').in('slug', ['g60', 'w214']);
  for (const g of gens!) await recomputeGeneration(svc, g.id as string, new Date().toISOString());
  const id = (s: string) => gens!.find((g) => g.slug === s)!.id as string;
  // contents for the three page types; start unpublished
  for (const [k, row] of Object.entries({
    compare: { page_type: 'COMPARE', generation_ids: [id('g60'), id('w214')], slug: 'g60-vs-w214', canonical_path: PATHS.compare, title: 'BMW 5시리즈 G60 vs 벤츠 E클래스 W214' },
    hub: { page_type: 'VEHICLE_HUB', generation_ids: [id('g60')], slug: '5-series', canonical_path: PATHS.hub, title: 'BMW 5시리즈 G60' },
    global: { page_type: 'GLOBAL_REVIEWS', generation_ids: [id('g60')], slug: '5-series-global', canonical_path: PATHS.global, title: 'BMW 5시리즈 G60 해외·국내 리뷰' },
    hubW: { page_type: 'VEHICLE_HUB', generation_ids: [id('w214')], slug: 'e-class', canonical_path: PATHS.hubW, title: '벤츠 E클래스 W214' },
  })) {
    const { data: old } = await svc.from('contents').select('id').eq('canonical_path', row.canonical_path).maybeSingle();
    if (old) { content[k] = old.id as string; continue; }
    const { data: c, error } = await svc.from('contents').insert({ ...row, body: { sections: [] } }).select('id').single();
    if (error) throw error;
    content[k] = c!.id as string;
  }
});

test('release test 10: unpublished -> 404 without a preview token; a valid token renders with noindex', async ({ page, request }) => {
  for (const k of Object.keys(content)) forceContentStatus(content[k]!, 'DRAFT');
  expect((await request.get(PATHS.compare)).status()).toBe(404);
  expect((await request.get(`${PATHS.compare}?preview=SYNTHETIC.bogus`)).status()).toBe(404);
  expect((await request.get(`/preview${PATHS.compare}`)).status()).toBe(404);
  await loginViaMagicLink(page, await ensureUser('e2e-s07-editor', 'EDITOR'), '/admin');
  const issued = await page.request.post(`/api/v1/admin/contents/${content.compare}/preview-token`);
  expect(issued.status()).toBe(201);
  const { url } = (await issued.json()) as { url: string };
  const res = await request.get(url);
  expect(res.status()).toBe(200);
  expect(res.headers()['x-robots-tag']).toContain('noindex');
  const html = await res.text();
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  expect(html).toContain('미리보기 · 아직 공개되지 않은 페이지입니다');
  // a newer token revokes the old link
  await page.request.post(`/api/v1/admin/contents/${content.compare}/preview-token`);
  expect((await request.get(url)).status()).toBe(404);
  // the sitemap lists no unpublished page
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain(PATHS.compare);
});

test('published compare page: SSR bars, grade, KR badge, sources, verified line; no images, no score words', async ({ page, request }) => {
  for (const k of ['compare', 'hub', 'global', 'hubW']) forceContentStatus(content[k]!, 'PUBLISHED');
  const res = await request.get(PATHS.compare);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('data-compare-table'); // server-rendered rows, not client-only
  expect(html).not.toMatch(/<meta name="robots" content="noindex/);
  expect(html).toContain('"@type":"BreadcrumbList"');
  await page.goto(PATHS.compare);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('vs');
  await expect(page.locator('[data-header-meta]')).toContainText('리뷰');
  await page.getByRole('radio', { name: '전체 리뷰' }).click();
  await expect(page.locator('[data-bar="shown"], [data-bar="insufficient"]').first()).toBeVisible();
  await expect(page.locator('[data-grade]').first()).toBeVisible();
  await expect(page.locator('[data-kr-badge]').first()).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/총점|승자|추천|별점|1위/);
  expect(await (await request.get('/sitemap.xml')).text()).toContain(PATHS.compare);
});

test('release test 11: reverse slug order -> 301 to dictionary order (query kept)', async ({ request }) => {
  const res = await request.get('/compare/w214-vs-g60?w=NVH:5', { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  const loc = new URL(res.headers().location!, 'http://x');
  expect(loc.pathname).toBe('/compare/g60-vs-w214');
  expect(loc.searchParams.get('w')).toBe('NVH:5');
});

test('release test 12: weights only reorder (and highlight) the 7 axes; no total appears', async ({ page }) => {
  await page.goto(PATHS.compare);
  await page.getByRole('radio', { name: '전체 리뷰' }).click();
  const order = () => page.locator('table[data-compare-table] tbody tr[data-dim]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-dim')));
  expect(await order()).toEqual(['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'VALUE']);
  const before = await page.locator('main').innerText();
  await page.getByLabel('정숙성 중요도').fill('5');
  await expect.poll(async () => (await order())[0]).toBe('NVH');
  await expect(page).toHaveURL(/w=NVH%3A5|w=NVH:5/);
  const after = await page.locator('main').innerText();
  expect(after).not.toMatch(/총점|합계 점수|승자|추천/);
  // same rows, same numbers: only the order changed
  expect(after.match(/\+\d+ · \d+ · −\d+/g)!.sort()).toEqual(before.match(/\+\d+ · \d+ · −\d+/g)!.sort());
  // reload keeps the weight from the URL
  await page.reload();
  // the URL weights are applied after hydration
  await expect.poll(async () => (await order())[0]).toBe('NVH');
  await expect(page.getByRole('radio', { name: '전체 리뷰' })).toHaveAttribute('aria-checked', 'true'); // scope kept in the URL too
});

test('public API reads v_* only and normalises the pair; hub and global-reviews render on the server', async ({ request }) => {
  const cmp = await request.get('/api/v1/compare?generations=w214,g60');
  expect(cmp.status()).toBe(200);
  const body = (await cmp.json()) as { generations: { slug: string }[]; dimensions: { code: string; results: { generation: string; scope: string }[] }[] };
  expect(body.generations.map((g) => g.slug)).toEqual(['g60', 'w214']);
  expect(body.dimensions.length).toBeGreaterThan(0);
  expect(JSON.stringify(body)).not.toMatch(/total|score|winner/i);
  expect((await request.get('/api/v1/generations/g60/consensus')).status()).toBe(200);
  expect((await request.get('/api/v1/vehicles/bmw/5-series')).status()).toBe(200);
  expect((await request.get('/api/v1/vehicles/bmw/no-such-model')).status()).toBe(404);
  const hub = await request.get(PATHS.hub);
  expect(hub.status()).toBe(200);
  expect(await hub.text()).toContain('data-kr-trims');
  const global = await request.get(PATHS.global);
  expect(global.status()).toBe(200);
  expect(await global.text()).toContain('data-reviewers');
});

// T7.6: the checks Lighthouse's SEO category runs, on the published pages (Lighthouse itself is not installed here)
test('SEO basics on published pages: status, title, description, canonical, lang, robots, one h1, link text, JSON-LD', async ({ request }) => {
  for (const p of [PATHS.compare, PATHS.hub, PATHS.global]) {
    const res = await request.get(p);
    expect(res.status(), p).toBe(200);
    const html = await res.text();
    expect(html, p).toMatch(/<html lang="ko"/);
    expect(html, p).toMatch(/<title>[^<]{5,} · carlens<\/title>/);
    expect(html, p).toMatch(/<meta name="description" content="[^"]{30,}"/);
    expect(html, p).toMatch(new RegExp(`<link rel="canonical" href="https?://[^"]+${p.replace(/\//g, '\/')}"`));
    expect(html, p).toMatch(/<meta name="viewport"/);
    expect(html, p).not.toMatch(/content="noindex/);
    expect((html.match(/<h1[\s>]/g) ?? []).length, p).toBe(1);
    expect(html, p).not.toMatch(/<a [^>]*>\s*(여기|click here|더보기)\s*<\/a>/i);
    expect(html, p).toContain('"@type":"BreadcrumbList"');
  }
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/Disallow: \/preview/);
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
});
