// G1-5b E2E (SYNTHETIC local data): the hub and the report show "이 분석에 쓴 출처" — the public sources (D-117: rights
// confirmed, link check passed) behind the published claims of that car — with a link to /sources; a source whose link
// check failed drops out; nothing is shown when no source qualifies. The link-check rows made here are removed after.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';
import { analysisSources } from '../../apps/web/src/lib/public/sources';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
const run = crypto.randomUUID();
let urls: string[] = [];

test.beforeAll(async () => {
  test.setTimeout(240_000);
  ({ svc } = await setupPublicPages('PUBLISHED'));
  const { data } = await svc.from('v_claim_public').select('canonical_url').eq('generation_slug', 'g60');
  urls = [...new Set((data ?? []).map((r) => r.canonical_url as string))];
  expect(urls.length).toBeGreaterThan(1);
  const ins = await svc.from('source_link_checks').insert(urls.map((url) => ({ run_id: run, url, kinds: ['REVIEW_SOURCE'], outcome: 'OK', method: 'HEAD' })));
  expect(ins.error).toBeNull();
});

test.afterAll(async () => { await svc.from('source_link_checks').delete().eq('run_id', run); });

test('hub and report list the sources behind the published analysis; a failed link drops out', async ({ page }) => {
  const want = await analysisSources(svc, 'g60');
  expect(want.length).toBeGreaterThan(0);
  await page.goto(PATHS.hub);
  const block = page.locator('[data-analysis-sources]');
  await expect(block.locator('h2')).toHaveText('이 분석에 쓴 출처');
  await expect(block.locator('[data-analysis-source]')).toHaveCount(want.length);
  for (const a of await block.locator('[data-source-link]').all()) {
    expect(want.map((w) => w.url)).toContain(await a.getAttribute('href'));
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await expect(block.locator('[data-all-sources]')).toHaveAttribute('href', '/sources?car=g60');
  await expect(block).not.toContainText(/추천|1위|최고|순위|점수|광고/);

  await page.goto(`${PATHS.hub}/report`);
  await expect(page.locator('[data-analysis-sources] [data-analysis-source]')).toHaveCount(want.length);

  // the newest check of one link fails -> that source leaves the block (the pages revalidate; read the data directly)
  const ins = await svc.from('source_link_checks').insert({ run_id: run, url: want[0]!.url, kinds: ['REVIEW_SOURCE'], outcome: 'FAILED', method: 'HEAD', checked_at: new Date(Date.now() + 60_000).toISOString() });
  expect(ins.error).toBeNull();
  expect((await analysisSources(svc, 'g60')).map((s) => s.url)).not.toContain(want[0]!.url);
});
