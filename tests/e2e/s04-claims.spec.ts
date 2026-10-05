// Session 4 E2E: claims from a SYNTHETIC review (mock LLM, no network) are edited, approved, rejected with a reason
// and bulk-approved on /admin/claims; every action is checked in the DB.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { ensureUser, loginViaMagicLink } from './auth';

test('editor reviews claims: edit, approve, reject with reason, bulk approve', async ({ page }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const email = await ensureUser('e2e-s04-editor', 'EDITOR');
  const editor = await signedIn('e2e-editor-data', 'EDITOR');
  const sourceId = await ingestFixture(editor, svc, fixtures()[2]!, `e2e-${Date.now().toString(36)}`);
  const ex = await extractSource(svc, mockLlm(), sourceId, editor.uid);
  expect(ex).toMatchObject({ ok: true, status: 'EXTRACTED' });
  const reviewId = (ex as { review_id: string }).review_id;

  await loginViaMagicLink(page, email, `/admin/claims?review=${reviewId}`);
  await expect(page.getByRole('heading', { name: 'SYNTHETIC synthetic_ko_g60_kr_520i' })).toBeVisible();
  const rows = page.locator('tr[data-claim-id]');
  await expect(rows).toHaveCount(8);
  // review assist: fixed-rule summary on top, rows in review order, so pick the claim by its evidence, not its position
  await expect(page.locator('[data-assist-summary]')).toContainText('검토 순서');
  const first = rows.filter({ has: page.locator('[data-evidence]', { hasText: 'PARAGRAPH 2' }) }).first();
  await expect(first.locator('[data-evidence]')).toContainText('승차감이 다소 단단하게');
  // the synthetic excerpts are in their paragraphs: every claim's excerpt is highlighted, nothing needs a source check
  await expect(page.locator('[data-excerpt-hit]')).toHaveCount(8);
  await expect(page.locator('[data-flag="EXCERPT_NOT_FOUND"], [data-flag="NO_EVIDENCE"]')).toHaveCount(0);
  await expect(page.locator('[data-select-clean]')).toContainText('8개만 선택');

  // edit the first claim
  const firstId = (await first.getAttribute('data-claim-id'))!;
  await first.getByRole('button', { name: '수정' }).click();
  await first.getByLabel('요약').fill('SYNTHETIC 편집: 리뷰어는 저속 승차감이 단단하다고 평가한다.');
  await first.getByRole('button', { name: '저장' }).click();
  await expect(page.locator(`tr[data-claim-id="${firstId}"]`)).toContainText('SYNTHETIC 편집');
  // approve it
  await page.locator(`tr[data-claim-id="${firstId}"]`).getByRole('button', { name: '승인' }).click();
  await expect(page.locator(`tr[data-claim-id="${firstId}"]`)).toHaveAttribute('data-status', 'APPROVED');
  // reject the second with a reason
  const second = rows.nth(1);
  const secondId = (await second.getAttribute('data-claim-id'))!;
  await second.getByLabel('거부 사유').fill('SYNTHETIC 원문과 다름');
  await second.getByRole('button', { name: '거부' }).click();
  await expect(page.locator(`tr[data-claim-id="${secondId}"]`)).toHaveAttribute('data-status', 'REJECTED');
  // bulk approve the rest
  await page.getByLabel('대기 전체 선택').check();
  await page.getByRole('button', { name: /일괄 승인/ }).click();
  await expect(page.getByRole('status').filter({ hasText: '6개 승인' })).toBeVisible();

  const { data } = await svc.from('claims').select('id,status,paraphrase_ko,rejected_reason,reviewed_by').eq('review_id', reviewId);
  const byId = Object.fromEntries(data!.map((c) => [c.id, c]));
  expect(byId[firstId]).toMatchObject({ status: 'APPROVED', paraphrase_ko: 'SYNTHETIC 편집: 리뷰어는 저속 승차감이 단단하다고 평가한다.' });
  expect(byId[secondId]).toMatchObject({ status: 'REJECTED', rejected_reason: 'SYNTHETIC 원문과 다름' });
  expect(data!.filter((c) => c.status === 'APPROVED')).toHaveLength(7);
  const { data: runs } = await svc.from('workflow_runs').select('actor_type,to_state').in('entity_id', data!.map((c) => c.id)).eq('job_type', 'TRANSITION').eq('status', 'SUCCEEDED');
  expect(runs!.every((r) => r.actor_type === 'HUMAN')).toBe(true);
  expect(runs).toHaveLength(8);
});
