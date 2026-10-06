// Track G · G0-1/G0-2 helper (SYNTHETIC sources): the Source Inbox shows per-generation readiness against the publish
// gate's source floor (distinct publishers, countries; usable = rights confirmed LINK_ONLY / LICENSED) and filters the
// list by generation.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localEnv, service } from '../db/local';
import { ensureUser, loginViaMagicLink } from './auth';

let svc: SupabaseClient;
const tag = Date.now().toString(36);
const slug = `syn-ready-${tag}`;

test.beforeAll(async () => {
  localEnv();
  svc = service();
  const src = (i: number, o: Record<string, unknown>) => ({ canonical_url: `https://review.example.invalid/${tag}/${i}`, url_hash: `syn-ready-${tag}-${i}`, source_type: 'ARTICLE', ingestion_method: 'ARTICLE', publisher: `SYNTHETIC Pub ${i}`, country_code: 'US', title: `SYNTHETIC ${tag} ${i}`, rights_status: 'UNKNOWN', metadata: { generation_slug: slug }, ...o });
  const { error } = await svc.from('sources').insert([
    src(1, {}), src(2, { country_code: 'KR' }), src(3, {}),
    src(4, { source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE', canonical_url: `https://www.youtube.com/watch?v=SYN${tag.slice(0, 8).padEnd(8, 'x')}` }),
    src(5, {}), src(6, {}),
  ]);
  expect(error).toBeNull(); // rows start NEW; rights are confirmed below through the editor API, as a person would
});

test('readiness row counts usable sources, publishers, countries and work left; the generation filter narrows the list', async ({ page }) => {
  await loginViaMagicLink(page, await ensureUser('e2e-ready-editor', 'EDITOR'), '/admin/sources');
  const { data: ids } = await svc.from('sources').select('id,title').like('title', `SYNTHETIC ${tag} %`);
  const id = (i: number) => ids!.find((r) => r.title === `SYNTHETIC ${tag} ${i}`)!.id;
  for (const [i, rights] of [[1, 'LINK_ONLY'], [2, 'LINK_ONLY'], [3, 'LICENSED'], [4, 'LINK_ONLY'], [5, 'RESTRICTED']] as const) {
    const r = await page.request.post(`/api/v1/admin/sources/${id(i)}/rights`, { data: { rights_status: rights } });
    expect(r.status(), `rights ${i}`).toBeLessThan(300);
  }
  await page.reload();
  const row = page.locator(`[data-ready="${slug}"]`);
  await expect(row).toBeVisible();
  const cells = row.locator('td');
  await expect(cells.nth(1)).toHaveText('4 / 6');  // usable / total (RESTRICTED and NEW not usable)
  await expect(cells.nth(2)).toHaveText('4');      // distinct publishers
  await expect(cells.nth(3)).toHaveText('2');      // countries
  await expect(cells.nth(4)).toHaveText('3 · 1');  // articles · videos
  await expect(cells.nth(5)).toHaveText('0');      // collected (none ingested yet)
  await expect(cells.nth(6)).toHaveText('1');      // watch notes left
  await expect(cells.nth(7)).toHaveText('1');      // waiting for rights
  await expect(row).toHaveAttribute('data-meets', 'no');

  await row.locator('a').first().click();
  await expect(page).toHaveURL(new RegExp(`gen=${slug}`));
  await expect(page.locator('[data-gen-filter]')).toBeVisible();
  const listed = page.locator('tr[data-source-id]');
  await expect(listed).toHaveCount(6);
  await page.locator('a', { hasText: 'RIGHTS_CHECK' }).click();
  await expect(page).toHaveURL(new RegExp(`status=RIGHTS_CHECK.*gen=${slug}|gen=${slug}.*status=RIGHTS_CHECK`));
  await expect(listed).toHaveCount(5); // 1-4 and the RESTRICTED 5 are RIGHTS_CHECK; 6 still NEW
});
