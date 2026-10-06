// Session 8 E2E: weight change -> claim click -> source click = one analytics_events row each (+ VIEW);
// evidence API has no excerpt fields; IP 60/min and session 300/h limits answer 429; bots are not recorded;
// /privacy exists. Data from tests/e2e/public-data.ts (SYNTHETIC).
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
let content: Record<string, string>;
const run = Date.now().toString(36);

test.beforeAll(async () => {
  test.setTimeout(240_000);
  ({ svc, content } = await setupPublicPages('PUBLISHED'));
});

test('weight change, claim click and source click are recorded once each (with the page VIEW)', async ({ page, context }) => {
  await page.goto(PATHS.compare);
  await expect(page.locator('table[data-compare-table]')).toBeVisible();
  await page.getByRole('radio', { name: '전체 리뷰' }).click();
  await page.getByLabel('정숙성 중요도').fill('5');
  await page.locator('[data-open-evidence="RIDE"]').first().click();
  const drawer = page.locator('dialog[data-evidence-drawer][open]');
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText('원문은 옮기지 않고');
  await drawer.locator('li[data-claim] button').first().click();
  await expect(drawer.locator('[data-evidence-detail]').first()).toContainText('문단');
  const [popup] = await Promise.all([context.waitForEvent('page'), drawer.locator('[data-evidence-detail] a[data-source-link]').first().click()]);
  await popup.close();
  const sid = (await context.cookies()).find((c) => c.name === 'cl_sid')?.value;
  expect(sid).toBeTruthy();
  await expect.poll(async () => {
    const { data } = await svc.from('analytics_events').select('event_name').eq('session_id', sid!);
    return (data ?? []).map((e) => e.event_name).sort();
  }, { timeout: 10_000 }).toEqual(['CLAIM_CLICK', 'SOURCE_CLICK', 'VIEW', 'WEIGHT_CHANGE']);
  const { data: rows } = await svc.from('analytics_events').select('event_name,content_id,dimension,payload').eq('session_id', sid!);
  for (const r of rows!) expect(r.content_id).toBe(content.compare);
  expect(rows!.find((r) => r.event_name === 'WEIGHT_CHANGE')).toMatchObject({ dimension: 'NVH', payload: { from: 3, to: 5 } });
  expect(rows!.find((r) => r.event_name === 'CLAIM_CLICK')!.dimension).toBe('RIDE');
});

test('evidence API: locator, source and paraphrase only; no original_excerpt / excerpt anywhere', async ({ request }) => {
  // F2-1: pick a public G60 claim whose evidence is an article paragraph. Other specs (s14 video reviews) leave public
  // claims with TIMESTAMP evidence behind, so "the first public claim" depended on test order.
  // Start from the newest PARAGRAPH evidence (a short id list: public claims pile up across runs and a long `in` list
  // makes the request URL too long).
  const { data: recent, error: e1 } = await svc.from('claim_evidence').select('claim_id').eq('locator_type', 'PARAGRAPH').order('created_at', { ascending: false }).limit(50);
  expect(e1).toBeNull();
  const { data: para, error: e2 } = await svc.from('v_claim_public').select('claim_id').eq('generation_slug', 'g60').in('claim_id', (recent ?? []).map((c) => c.claim_id)).limit(1);
  expect(e2).toBeNull();
  expect(para?.length, 'a public G60 claim with PARAGRAPH evidence (tests/e2e/public-data.ts)').toBe(1);
  const claim = para![0]!;
  const res = await request.get(`/api/v1/claims/${claim.claim_id}/evidence`);
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).not.toMatch(/original_excerpt|"excerpt"/);
  const body = JSON.parse(text) as { paraphrase_ko: string; evidence: { locator_type: string; url: string }[] };
  expect(body.paraphrase_ko.length).toBeGreaterThan(0);
  expect(body.evidence[0]).toMatchObject({ locator_type: 'PARAGRAPH' });
  expect((await request.get('/api/v1/claims/00000000-0000-4000-8000-000000000000/evidence')).status()).toBe(404);
});

test('rate limits: 61st event in a minute from one IP and 301st in an hour from one session -> 429', async ({ playwright }) => {
  const ip = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3000' });
  const statuses: number[] = [];
  for (let i = 0; i < 61; i++) {
    const r = await ip.post('/api/v1/events', { headers: { 'x-real-ip': `synthetic-ip-${run}`, 'user-agent': 'Mozilla/5.0 SYNTHETIC test' }, data: { event_name: 'VIEW', content_id: content.compare } });
    statuses.push(r.status());
  }
  expect(statuses.slice(0, 60).every((s) => s === 204)).toBe(true);
  expect(statuses[60]).toBe(429);
  await ip.dispose();

  const session = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3000' });
  let last = 0;
  for (let i = 0; i < 301; i++) {
    const r = await session.post('/api/v1/events', { headers: { 'x-real-ip': `synthetic-sess-${run}-${i}`, 'user-agent': 'Mozilla/5.0 SYNTHETIC test' }, data: { event_name: 'VIEW', content_id: content.compare } });
    last = r.status();
    if (i < 300) expect(last, `event ${i + 1}`).toBe(204);
  }
  expect(last).toBe(429);
  await session.dispose();
});

test('bots and bad input: a crawler UA is accepted but not stored; unknown events are 422', async ({ request }) => {
  const before = (await svc.from('analytics_events').select('id', { count: 'exact', head: true })).count;
  const bot = await request.post('/api/v1/events', { headers: { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)', 'x-real-ip': `synthetic-bot-${run}` }, data: { event_name: 'VIEW' } });
  expect(bot.status()).toBe(204);
  expect((await svc.from('analytics_events').select('id', { count: 'exact', head: true })).count).toBe(before);
  const bad = await request.post('/api/v1/events', { headers: { 'user-agent': 'Mozilla/5.0 SYNTHETIC', 'x-real-ip': `synthetic-bad-${run}` }, data: { event_name: 'PURCHASE' } });
  expect(bad.status()).toBe(422);
});

test('/privacy is a static notice linked from public pages', async ({ page }) => {
  await page.goto(PATHS.compare);
  await page.getByRole('link', { name: '개인정보·쿠키 안내' }).click();
  await expect(page.getByRole('heading', { name: '개인정보·쿠키 안내', level: 1 })).toBeVisible();
  await expect(page.locator('main')).toContainText('cl_sid');
});
