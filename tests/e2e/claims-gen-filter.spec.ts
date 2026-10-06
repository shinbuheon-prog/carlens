// Track G · G0-4 helper (SYNTHETIC review, mock LLM): /admin/claims shows a per-generation summary, filters the list by
// generation (?gen=<slug>, same as Source Inbox) and lists reviews with claims still waiting first.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { ensureUser, loginViaMagicLink } from './auth';

test('claim list: generation summary, ?gen= filter, waiting reviews first', async ({ page }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const editor = await signedIn('e2e-genf-data', 'EDITOR');
  const ex = await extractSource(svc, mockLlm(), await ingestFixture(editor, svc, fixtures()[2]!, `e2e-genf-${Date.now().toString(36)}`), editor.uid);
  expect(ex).toMatchObject({ ok: true, status: 'EXTRACTED' });
  const reviewId = (ex as { review_id: string }).review_id;
  const { data: rv } = await svc.from('reviews').select('generations(slug,code)').eq('id', reviewId).single();
  const g = rv!.generations as unknown as { slug: string; code: string };

  await loginViaMagicLink(page, await ensureUser('e2e-genf-editor', 'EDITOR'), '/admin/claims');
  const chip = page.locator(`[data-gen-summary="${g.slug}"]`); // slug, since codes repeat across the catalog
  await expect(chip).toContainText(g.code);
  await expect(chip).toContainText(/리뷰 \d+ · 대기 \d+ · 승인 \d+ · 거부 \d+/);
  await chip.click();
  await expect(page).toHaveURL(new RegExp(`gen=${g.slug}`));
  await expect(chip).toHaveAttribute('aria-current', 'page');
  const rows = page.locator('tr[data-review-id]');
  await expect(rows.locator('td:nth-child(2)')).toHaveText(Array(await rows.count()).fill(g.code)); // only this generation
  await expect(page.locator(`tr[data-review-id="${reviewId}"]`)).toBeVisible();
  // waiting first: once a row shows 0 waiting, no later row has claims waiting
  const waiting = (await rows.locator('td:nth-child(4)').allTextContents()).map((t) => Number(t.trim().split(' / ')[0]) > 0);
  expect(waiting.indexOf(false) === -1 || !waiting.slice(waiting.indexOf(false)).includes(true)).toBe(true);
});
