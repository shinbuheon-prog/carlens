// Rights sheet (D-31, C-04): SYNTHETIC sources waiting for rights, grouped by generation; nothing preselected; the
// editor fills one generation with LINK_ONLY, marks one RESTRICTED, confirms in the page; the DB records the rights,
// RIGHTS_CHECK and a HUMAN transition per source. Anon cannot open the sheet.
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { localEnv, service } from '../db/local';
import { ensureUser, loginViaMagicLink } from './auth';

test('editor confirms rights for a generation in one pass; nothing is preselected; transitions are HUMAN', async ({ page, browser }) => {
  localEnv();
  const svc = service();
  const tag = Date.now().toString(36);
  const { data: gen } = await svc.from('generations').select('slug').like('slug', 'syn-%').limit(1).single();
  const slug = gen!.slug as string;
  const rows = [1, 2, 3].map((n) => {
    const url = `https://review.example.invalid/syn-${tag}-${n}`;
    return { source_type: 'ARTICLE', canonical_url: url, url_hash: createHash('sha256').update(url).digest('hex'), publisher: `SYNTHETIC Pub ${n}`, country_code: n === 3 ? 'US' : 'KR', title: `SYNTHETIC review ${tag} ${n}`, ingestion_method: 'ARTICLE', metadata: { generation_slug: slug } };
  });
  const { data: ins, error } = await svc.from('sources').insert(rows).select('id,title');
  expect(error).toBeNull();
  const id = (n: number) => ins!.find((r) => r.title === `SYNTHETIC review ${tag} ${n}`)!.id as string;

  await loginViaMagicLink(page, await ensureUser('e2e-rights-editor', 'EDITOR'), '/admin/sources');
  await page.locator('[data-rights-sheet-link]').click();
  const group = page.locator(`[data-rights-group="${slug}"]`);
  await expect(group.locator(`[data-rights-source="${id(1)}"]`)).toBeVisible();
  await expect(group.locator('[aria-checked="true"]')).toHaveCount(0); // nothing preselected
  await group.locator(`[data-rights-source="${id(3)}"] [data-choice="RESTRICTED"]`).click();
  await group.getByRole('button', { name: /빈 칸 모두/ }).click();
  await expect(group.locator(`[data-rights-source="${id(1)}"] [data-choice="LINK_ONLY"]`)).toHaveAttribute('aria-checked', 'true');
  await expect(group.locator(`[data-rights-source="${id(3)}"] [data-choice="RESTRICTED"]`)).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-rights-start]').click();
  await expect(page.locator('[data-rights-confirm-box]')).toContainText('내 이름으로 확정');
  await page.locator('[data-rights-confirm]').click();
  await expect(page.getByRole('status')).toContainText(/확정 \d+건/, { timeout: 60_000 });

  const { data: after } = await svc.from('sources').select('id,status,rights_status').in('id', [id(1), id(2), id(3)]);
  const by = Object.fromEntries(after!.map((r) => [r.id, r]));
  expect(by[id(1)]).toMatchObject({ status: 'RIGHTS_CHECK', rights_status: 'LINK_ONLY' });
  expect(by[id(2)]).toMatchObject({ status: 'RIGHTS_CHECK', rights_status: 'LINK_ONLY' });
  expect(by[id(3)]).toMatchObject({ rights_status: 'RESTRICTED' });
  const { data: runs } = await svc.from('workflow_runs').select('actor_type').in('entity_id', [id(1), id(2), id(3)]).eq('job_type', 'TRANSITION').eq('status', 'SUCCEEDED');
  expect(runs!.length).toBeGreaterThanOrEqual(3);
  expect(runs!.every((r) => r.actor_type === 'HUMAN')).toBe(true);

  const anon = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await anon.goto('/admin/sources/rights');
  await expect(anon).toHaveURL(/\/login/);
});
