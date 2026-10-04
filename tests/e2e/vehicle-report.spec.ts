// D-95 vehicle report: published review intelligence only; the profile follows the fixed rule over v_consensus_latest;
// split dimensions list what to check on a test drive; unpublished cars answer 404; no score words.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';

let svc: SupabaseClient;
test.beforeAll(async () => { test.setTimeout(240_000); ({ svc } = await setupPublicPages('PUBLISHED')); });

test('report profile and test-drive checks follow the public consensus; hub links to it; 404 when unpublished', async ({ page, request }) => {
  const { data: rows } = await svc.from('v_consensus_latest').select('dimension,grade,insufficient').eq('generation_slug', 'g60').eq('scope', 'GLOBAL');
  const split = rows!.filter((x) => !x.insufficient && x.grade === 'DISAGREEMENT').length;
  const thin = rows!.filter((x) => x.insufficient).length;
  const want = thin * 2 > rows!.length ? 'NONE' : split === 0 ? 'ONE_VOICE' : split <= 2 ? 'MOSTLY' : 'TASTE';
  await page.goto(PATHS.hub);
  await page.locator('[data-report-link]').click();
  await expect(page).toHaveURL(/\/cars\/bmw\/5-series\/report$/);
  await expect(page.locator('[data-profile]')).toHaveAttribute('data-profile', want);
  await expect(page.locator('[data-report-facts]')).toContainText(`${split}개`);
  for (const x of rows!.filter((y) => !y.insufficient && y.grade === 'DISAGREEMENT')) await expect(page.locator(`[data-check-item="${x.dimension}"]`)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
  expect((await request.get('/cars/porsche/cayenne/report')).status()).toBe(404);
});
