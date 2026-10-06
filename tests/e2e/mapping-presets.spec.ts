// G0-4 mapping desk presets (SYNTHETIC review, mock LLM): "메모 틀 채우기" fills the note from market / trims / relation,
// a "___" left in the note blocks the confirm, "해외 리뷰 기본값" sets the market-specific axes; the person confirms.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { ensureUser, loginViaMagicLink } from './auth';

test('note template and overseas defaults fill the form; placeholders block the confirm', async ({ page }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const tag = Date.now().toString(36);
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const en = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[0]!, `e2emp-${tag}`), data.uid);
  const id = (en as { review_id: string }).review_id;

  await loginViaMagicLink(page, await ensureUser('e2e-mp-editor', 'EDITOR'), `/admin/mappings?review=${id}`);
  await page.getByRole('button', { name: '매처 실행' }).click(); // the form opens once the matcher has run (NEEDS_HUMAN)
  await expect(page.getByRole('status').filter({ hasText: 'NEEDS_HUMAN' })).toBeVisible();
  await page.reload();
  await page.getByLabel('트림 이름(리뷰 표기 그대로)').fill(`540i SYNTHETIC-${tag}`);
  await page.getByRole('radio').first().check();
  await page.getByLabel('관계').selectOption('DIFFERENT_POWERTRAIN');
  await page.locator('[data-note-template]').click();
  const note = page.getByLabel(/차이 메모/);
  await expect(note).toHaveValue(new RegExp(`^미국 사양 540i SYNTHETIC-${tag}\. .*파워트레인 다름: 리뷰 차량 ___`));
  await page.locator('[data-overseas-defaults]').click();
  await expect(page.getByLabel('가성비 적용 여부')).toHaveValue('PARTIAL');
  await expect(page.getByLabel('잔존가치 적용 여부')).toHaveValue('NOT_APPLICABLE');
  await expect(page.getByLabel('승차감 적용 여부')).toHaveValue('APPLICABLE');
  await page.getByRole('button', { name: '매핑 확정 (MAPPED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '___를 확인한 내용으로' })).toBeVisible();
  expect((await svc.from('reviews').select('status').eq('id', id).single()).data!.status).not.toBe('MAPPED');

  await note.fill((await note.inputValue()).replace('리뷰 차량 ___', '리뷰 차량 SYNTHETIC 6기통').replace('국내 ___', '국내 SYNTHETIC 4기통'));
  await page.getByRole('button', { name: '매핑 확정 (MAPPED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '매핑을 확정했습니다' })).toBeVisible();
  const { data: r } = await svc.from('reviews').select('status,reviewed_trim_id').eq('id', id).single();
  const { data: m } = await svc.from('trim_mappings').select('delta_notes,trim_mapping_dimensions(dimension,applicability)').eq('review_trim_id', r!.reviewed_trim_id).single();
  expect(r!.status).toBe('MAPPED');
  expect(m!.delta_notes).not.toContain('___');
  const dims = Object.fromEntries((m!.trim_mapping_dimensions as { dimension: string; applicability: string }[]).map((d) => [d.dimension, d.applicability]));
  expect([dims.VALUE, dims.AS_NETWORK, dims.KR_OPTION_FIT, dims.HANDLING]).toEqual(['PARTIAL', 'NOT_APPLICABLE', 'NOT_APPLICABLE', 'APPLICABLE']);
});
