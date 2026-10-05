// Session 5 E2E: mapping desk (KR self-mapping, US trim with delta notes + axis grid) and the Fact Check screen.
// Data: SYNTHETIC reviews (mock LLM); KR trims carry official-list NAMES only; prices typed here are SYNTHETIC.
import { expect, test } from '@playwright/test';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { ensureUser, loginViaMagicLink } from './auth';

test('mapping desk confirms a KR review and a US review; fact check adds a price and a verification', async ({ page }) => {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const tag = Date.now().toString(36);
  const { data: g60 } = await svc.from('generations').select('id').eq('slug', 'g60').single();
  for (const name of ['520i', '530i xDrive']) await svc.from('trims').upsert({ generation_id: g60!.id, market_code: 'KR', name, active: true }, { onConflict: 'generation_id,market_code,name' });
  const { data: krTrims } = await svc.from('trims').select('id').eq('generation_id', g60!.id).eq('market_code', 'KR').in('name', ['520i', '530i xDrive']);
  await svc.from('trim_mappings').delete().in('kr_trim_id', krTrims!.map((t) => t.id));
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const ko = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[2]!, `e2e5k-${tag}`), data.uid);
  const en = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[0]!, `e2e5u-${tag}`), data.uid);
  const koId = (ko as { review_id: string }).review_id;
  const enId = (en as { review_id: string }).review_id;

  await loginViaMagicLink(page, await ensureUser('e2e-s05-editor', 'EDITOR'), '/admin/mappings');
  await expect(page.getByRole('heading', { name: 'Trim Mapping' })).toBeVisible();
  // run the matcher from the list
  for (const id of [koId, enId]) {
    const row = page.locator(`tr[data-review-id="${id}"]`);
    await row.getByRole('button', { name: '매처 실행' }).click();
    await expect(row).not.toHaveAttribute('data-status', 'EXTRACTED');
  }
  await expect(page.locator(`tr[data-review-id="${koId}"]`)).toHaveAttribute('data-status', 'MATCHED');
  await expect(page.locator(`tr[data-review-id="${enId}"]`)).toHaveAttribute('data-status', 'NEEDS_HUMAN');

  // KR: self-mapping, all axes APPLICABLE by default
  await page.goto(`/admin/mappings?review=${koId}`);
  await expect(page.getByRole('radio', { name: /^520i 점수/ })).toBeChecked();
  await page.getByRole('button', { name: '매핑 확정 (MAPPED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '매핑을 확정했습니다' })).toBeVisible();

  // US: new trim named as in the review, CLOSE + notes, two axes changed
  await page.goto(`/admin/mappings?review=${enId}`);
  await page.getByLabel('트림 이름(리뷰 표기 그대로)').fill(`540i xDrive SYNTHETIC-${tag}`);
  await page.getByRole('radio', { name: '530i xDrive', exact: true }).check();
  await page.getByLabel('관계').selectOption('DIFFERENT_POWERTRAIN');
  await page.getByLabel(/차이 메모/).fill('SYNTHETIC: 엔진이 다름');
  await page.getByLabel('파워트레인 적용 여부').selectOption('NOT_APPLICABLE');
  await page.getByLabel('연비·효율 적용 여부').selectOption('NOT_APPLICABLE');
  await page.getByRole('button', { name: '매핑 확정 (MAPPED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '매핑을 확정했습니다' })).toBeVisible();

  const { data: reviews } = await svc.from('reviews').select('id,status,reviewed_trim_id').in('id', [koId, enId]);
  expect(reviews!.every((r) => r.status === 'MAPPED')).toBe(true);
  const enTrim = reviews!.find((r) => r.id === enId)!.reviewed_trim_id;
  const { data: m } = await svc.from('trim_mappings').select('equivalence,delta_notes,status,trim_mapping_dimensions(dimension,applicability)').eq('review_trim_id', enTrim).single();
  expect(m).toMatchObject({ equivalence: 'DIFFERENT_POWERTRAIN', delta_notes: 'SYNTHETIC: 엔진이 다름', status: 'CONFIRMED' });
  const dims = Object.fromEntries((m!.trim_mapping_dimensions as { dimension: string; applicability: string }[]).map((d) => [d.dimension, d.applicability]));
  expect(Object.keys(dims)).toHaveLength(14);
  expect([dims.POWERTRAIN, dims.EFFICIENCY, dims.RIDE]).toEqual(['NOT_APPLICABLE', 'NOT_APPLICABLE', 'APPLICABLE']);

  // Fact Check: add a SYNTHETIC price, stamp verified_at
  // a SYNTHETIC KR trim: real trims carry seeded official prices that tests must not overwrite (seed refuses a changed price)
  const { data: st } = await svc.from('trims').insert({ generation_id: g60!.id, market_code: 'KR', name: `SYNTHETIC FactCheck ${tag}`, active: true }).select('id').single();
  const krId = st!.id as string;
  await page.goto('/admin/vehicles/g60');
  const trimRow = page.locator(`tr[data-trim-id="${krId}"]`);
  await trimRow.getByLabel('가격(원)').fill('10000000');
  await trimRow.getByLabel('적용 시작일').fill('2026-09-01');
  await trimRow.getByRole('button', { name: '추가' }).click();
  await expect(trimRow.locator('[data-price]')).toContainText('10,000,000원');
  await trimRow.getByRole('button', { name: '오늘 확인함' }).click();
  await expect(trimRow).not.toContainText('확인 필요');
});
