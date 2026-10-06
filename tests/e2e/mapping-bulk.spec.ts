// D-119 bulk mapping (SYNTHETIC reviews, mock LLM): the list shows the plan per row; ticking rows and "선택 일괄 확정"
// confirms them as HUMAN — a US review without a reviewed trim becomes UNKNOWN (no KR trim, trim-dependent axes
// partial), a KR review with a matching trim becomes SAME. The trim delta view lists the UNKNOWN row.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { ensureUser, loginViaMagicLink } from './auth';

test('bulk confirm applies the shown plan: UNKNOWN for a review without a trim, SAME for a KR review', async ({ page }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const tag = Date.now().toString(36);
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const en = (await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[0]!, `e2emb-u-${tag}`), data.uid)) as { review_id: string };
  const ko = (await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[2]!, `e2emb-k-${tag}`), data.uid)) as { review_id: string };
  // the US review: drop its reviewed trim so the plan is UNKNOWN
  const { data: rv } = await svc.from('reviews').select('test_conditions').eq('id', en.review_id).single();
  await svc.from('reviews').update({ test_conditions: { ...(rv!.test_conditions as object), reviewed_trim_candidate: null } }).eq('id', en.review_id);
  // the KR review's trim must exist as a KR trim for SAME (fixture 2 is a 520i review)
  const { data: g60 } = await svc.from('generations').select('id').eq('slug', 'g60').single();
  await svc.from('trims').upsert({ generation_id: g60!.id, market_code: 'KR', name: '520i', active: true }, { onConflict: 'generation_id,market_code,name' });

  await loginViaMagicLink(page, await ensureUser('e2e-mb-editor', 'EDITOR'), '/admin/mappings');
  const rowU = page.locator(`tr[data-review-id="${en.review_id}"]`);
  const rowK = page.locator(`tr[data-review-id="${ko.review_id}"]`);
  await expect(rowU.locator('[data-bulk-plan]')).toHaveText('트림 확인 안 됨');
  await expect(rowK.locator('[data-bulk-plan]')).toContainText('같은 트림 → 520i');
  await rowU.getByLabel('일괄 확정에 포함').check();
  await rowK.getByLabel('일괄 확정에 포함').check();
  await page.getByRole('button', { name: '선택 일괄 확정' }).click();
  await expect(page.getByRole('status').filter({ hasText: '2건 확정' })).toBeVisible();

  const { data: rs } = await svc.from('reviews').select('id,status,reviewed_trim_id').in('id', [en.review_id, ko.review_id]);
  expect(rs!.every((r) => r.status === 'MAPPED')).toBe(true);
  const u = rs!.find((r) => r.id === en.review_id)!;
  const { data: m } = await svc.from('trim_mappings').select('equivalence,kr_trim_id,delta_notes,trim_mapping_dimensions(dimension,applicability)').eq('review_trim_id', u.reviewed_trim_id).eq('status', 'CONFIRMED').single();
  expect(m).toMatchObject({ equivalence: 'UNKNOWN', kr_trim_id: null });
  expect(m!.delta_notes).toContain('리뷰 차량 트림 확인 안 됨');
  const dims = Object.fromEntries((m!.trim_mapping_dimensions as { dimension: string; applicability: string }[]).map((d) => [d.dimension, d.applicability]));
  expect([dims.POWERTRAIN, dims.INTERIOR_QUALITY, dims.RESIDUAL]).toEqual(['PARTIAL', 'APPLICABLE', 'NOT_APPLICABLE']);
  const { data: d } = await svc.from('v_trim_deltas_preview').select('review_trim_name,kr_trim_name,equivalence').eq('generation_slug', 'g60').eq('equivalence', 'UNKNOWN');
  expect(d!.some((x) => x.review_trim_name === '트림 미확인' && x.kr_trim_name === null)).toBe(true);
});
