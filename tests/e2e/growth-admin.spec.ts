// /admin/growth: an editor sees the growth funnel and the early KPI (same computation as the terminal report);
// a visitor without a session is sent to login. Read-only page.
import { expect, test } from '@playwright/test';
import { ensureUser, loginViaMagicLink } from './auth';

test('editor sees the funnel, KPI and next actions; window switch works; anon is redirected', async ({ page, browser }) => {
  await loginViaMagicLink(page, await ensureUser('e2e-growth-editor', 'EDITOR'), '/admin/growth');
  await expect(page.getByRole('heading', { name: 'Growth' })).toBeVisible();
  await expect(page.locator('[data-funnel] li')).toHaveCount(5);
  await expect(page.locator('[data-kpi-pairs]')).toHaveText(/^\d+$/);
  // brand interest (monetization groundwork): anonymous session counts, internal only
  await expect(page.locator('[data-audience-by-brand]')).toContainText('브랜드별 관심');
  await expect(page.locator('[data-media-kit-text]')).toContainText('방문 세션');
  await expect(page.locator('[data-media-kit-text]')).not.toContainText('SYNTHETIC');
  // G3-2: every event name listed with counts and sessions; source / outbound clicks split by kind
  await expect(page.locator('[data-event-counts] tr[data-event]')).toHaveCount(13);
  for (const n of ['GARAGE_COMPARE_START', 'WEIGHT_CHANGE', 'SOURCE_CLICK', 'OUTBOUND_CLICK']) {
    await expect(page.locator(`[data-event="${n}"] td`).nth(2)).toHaveText(/^\d+$/);
  }
  await page.getByRole('link', { name: '30일' }).click();
  await expect(page.getByRole('link', { name: '30일' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  const anon = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await anon.goto('/admin/growth');
  await expect(anon).toHaveURL(/\/login/);
});
