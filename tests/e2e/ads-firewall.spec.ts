/// <reference lib="dom" /> // page.evaluate callbacks run in the browser
// D-98 ADS_FIREWALL / D-101 DEALER_TAB_IS_AD (SYNTHETIC ads on the published G60/W214 fixture):
//   listed ads show only in their slots, always labelled "광고"; the review-intelligence surfaces — consensus section,
//   evidence drawer, /compare, /cars/*/report — contain no ad or dealer card; dealer cards are ads ordered by brand
//   then contract start; an unlisted ad never shows.
import { expect, test, type Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';
import { ensureUser } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const AD = '[data-ad-slot], [data-ad], [data-dealer-card]';

test.beforeAll(async () => {
  test.setTimeout(240_000);
  ({ svc } = await setupPublicPages('PUBLISHED'));
  await ensureUser('e2e-ads-admin', 'ADMIN');
  const { data: u } = await svc.from('users').select('id').eq('display_name', 'SYNTHETIC e2e-ads-admin').single();
  const by = { listed_at: new Date().toISOString(), listed_by: u!.id };
  const { data: bmw } = await svc.from('brands').select('id').eq('slug', 'bmw').single();
  await svc.from('ad_slots').delete().like('slot_key', 'syn-%');
  const ad = (key: string, scope: string, listed: boolean) => ({ slot_key: `syn-${key}-${tag}`, page_scope: scope, partner_name: 'SYNTHETIC Partner', creative_url: 'https://ad.example.invalid/creative.png', target_url: 'https://ad.example.invalid/', alt_ko: 'SYNTHETIC 광고 소재', ...(listed ? by : {}) });
  expect((await svc.from('ad_slots').insert([ad('hub', 'hub_footer', true), ad('brand', 'brand_footer', true), ad('partners', 'partners', true), ad('hidden', 'hub_footer', false)])).error).toBeNull();
  const today = new Date(), d = (n: number) => new Date(today.getTime() + n * 86400_000).toISOString().slice(0, 10);
  await svc.from('dealer_channels').delete().like('dealer_name', 'SYNTHETIC%');
  expect((await svc.from('dealer_channels').insert([
    { brand_id: bmw!.id, dealer_name: `SYNTHETIC Dealer B ${tag}`, channel_url: 'https://dealer.example.invalid/b', contract_start: d(-5), contract_end: d(30), ...by },
    { brand_id: bmw!.id, dealer_name: `SYNTHETIC Dealer A ${tag}`, channel_url: 'https://dealer.example.invalid/a', contract_start: d(-10), contract_end: d(30), ...by },
    { brand_id: bmw!.id, dealer_name: `SYNTHETIC Dealer Expired ${tag}`, channel_url: 'https://dealer.example.invalid/x', contract_start: d(-60), contract_end: d(-1), ...by },
  ])).error).toBeNull();
});

async function noAdsInside(page: Page, selector: string) {
  const zones = page.locator(selector);
  expect(await zones.count(), `${selector} exists`).toBeGreaterThan(0);
  // a snapshot count, not a retrying assertion: callers wait for networkidle first, and a retry would let a re-render
  // that drops a planted FIXTURE node turn the false-pass guard green (F2-1, 2026-10-06 run 3)
  for (const z of await zones.all()) expect(await z.locator(AD).count(), `ads inside ${selector}`).toBe(0);
}

test('ads show only in their slots, labelled 광고; an unlisted ad never shows', async ({ page }) => {
  await page.goto(PATHS.hub);
  const slot = page.locator('[data-ad-slot="hub_footer"]');
  await expect(slot).toBeVisible();
  await expect(slot.locator(`[data-ad="syn-hub-${tag}"] [data-ad-label]`)).toHaveText('광고');
  await expect(slot.locator(`[data-ad="syn-hub-${tag}"]`)).toHaveAttribute('rel', /sponsored/);
  await expect(page.locator(`[data-ad="syn-hidden-${tag}"]`)).toHaveCount(0);
  await page.goto('/partners');
  await expect(page.locator(`[data-ad-slot="partners"] [data-ad="syn-partners-${tag}"]`)).toBeVisible();
});

test('firewall: no ad or dealer card inside the consensus section, evidence drawer, compare or report', async ({ page }) => {
  await page.goto(PATHS.hub);
  await page.waitForLoadState('networkidle');
  await noAdsInside(page, '[data-review-intelligence]');
  await page.locator('[data-review-intelligence] [data-open-evidence]').first().click();
  await expect(page.locator('[data-evidence-drawer][open]')).toHaveCount(1);
  await noAdsInside(page, '[data-evidence-drawer]');
  await page.goto(PATHS.compare);
  await expect(page.locator(AD)).toHaveCount(0);
  await page.goto('/cars/bmw/5-series/report');
  await expect(page.locator('[data-vehicle-report]')).toBeVisible();
  await expect(page.locator(AD)).toHaveCount(0);
});

// false-pass guard: a SYNTHETIC ad and dealer card planted in the page DOM (not in the DB) must fail the same checks
test('firewall checks fail on a planted ad FIXTURE', async ({ page }) => {
  // wait until React has hydrated the zone (its DOM node carries a React fiber key): planting earlier makes hydration fail,
  // React regenerates the tree on the client and the planted node disappears (F2-1, 2026-10-06 run 3)
  const hydrated = (selector: string) => page.waitForFunction((s) => {
    const el = document.querySelector(s);
    return !!el && Object.keys(el).some((k) => k.startsWith('__reactFiber'));
  }, selector, { timeout: 30_000 });
  const plant = async (selector: string, attr: string) => { await hydrated(selector); await page.evaluate(([s, a]) => {
    const el = document.createElement('aside');
    el.setAttribute(a!, 'syn-planted');
    el.textContent = 'SYNTHETIC planted ad';
    document.querySelector(s!)!.appendChild(el);
  }, [selector, attr]); };
  await page.goto(PATHS.hub);
  await page.waitForLoadState('networkidle'); // plant after hydration, or React re-renders the section and drops it
  await noAdsInside(page, '[data-review-intelligence]');
  await plant('[data-review-intelligence]', 'data-ad');
  await expect(page.locator('[data-review-intelligence] [data-ad="syn-planted"]')).toHaveCount(1);
  await expect(noAdsInside(page, '[data-review-intelligence]')).rejects.toThrow();
  await page.goto(PATHS.compare);
  await page.waitForLoadState('networkidle');
  await expect(page.locator(AD)).toHaveCount(0);
  await plant('main', 'data-dealer-card');
  await expect(page.locator(AD)).toHaveCount(1);
});

test('dealer channels: every card is an ad with its period, brand then contract-start order, expired hidden, no form', async ({ page }) => {
  await page.goto('/partners');
  await page.locator('[data-dealers-link]').click();
  await expect(page).toHaveURL(/\/partners\/dealers$/);
  const cards = page.locator('[data-dealer-brand="bmw"] [data-dealer-card]');
  const names = await cards.locator('.font-semibold').allTextContents();
  const mine = names.filter((n) => n.includes(tag));
  expect(mine).toEqual([`SYNTHETIC Dealer A ${tag}`, `SYNTHETIC Dealer B ${tag}`]);
  for (const c of await cards.all()) {
    await expect(c.locator('[data-ad-label]')).toHaveText('광고');
    await expect(c).toContainText('광고 기간');
    await expect(c.locator('[data-dealer-link]')).toHaveAttribute('target', '_blank');
  }
  await expect(page.locator('main form, main input, main textarea')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자|추천 딜러|베스트 딜러|인기 딜러|법률 확인 요청|법률 검토 완료|문제없음/);
});
