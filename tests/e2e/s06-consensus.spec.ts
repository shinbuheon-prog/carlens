// Session 6 E2E: consensus preview. ADMIN recomputes from the screen; an EDITOR sees the results but cannot recompute.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { ensureUser, loginViaMagicLink } from './auth';

test('admin recomputes g60 from the preview; editor cannot', async ({ browser }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  // make sure g60 has at least one approved claim (SYNTHETIC review, mock LLM)
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const ex = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[0]!, `e2e6-${Date.now().toString(36)}`), data.uid);
  const { data: claims } = await svc.from('claims').select('id').eq('review_id', (ex as { review_id: string }).review_id).limit(2);
  for (const c of claims!) await decideClaim(data.client, svc, data.uid, c.id, 'APPROVED', null);

  const editorPage = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(editorPage, await ensureUser('e2e-s06-editor', 'EDITOR'), '/admin/consensus/g60');
  await expect(editorPage.getByRole('heading', { name: 'Consensus · G60' })).toBeVisible();
  await expect(editorPage.getByRole('button', { name: '재계산' })).toHaveCount(0);
  expect((await editorPage.request.post('/api/v1/admin/consensus/recompute?generation=g60')).status()).toBe(403);

  const adminPage = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(adminPage, await ensureUser('e2e-s06-admin', 'ADMIN'), '/admin/consensus/g60');
  await adminPage.waitForLoadState('networkidle'); // the button works only after hydration
  const recompute = adminPage.waitForResponse((r) => r.url().includes('/api/v1/admin/consensus/recompute'), { timeout: 90_000 });
  await adminPage.getByRole('button', { name: '재계산' }).click();
  const res = await recompute;
  expect(res.status(), await res.text()).toBe(200);
  await expect(adminPage.getByRole('status').filter({ hasText: '재계산했습니다' })).toBeVisible();
  await expect(adminPage.locator('table[data-snapshots] tr[data-dim]').first()).toBeVisible();
  await expect(adminPage.locator('table[data-votes] tbody tr').first()).toBeVisible();
  const { data: g } = await svc.from('generations').select('id').eq('slug', 'g60').single();
  const { count } = await svc.from('consensus_snapshots').select('id', { count: 'exact', head: true }).eq('generation_id', g!.id).eq('is_latest', true);
  expect(count).toBeGreaterThan(0);
});
