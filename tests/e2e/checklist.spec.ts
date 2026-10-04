// D-94: the test-drive checklist on a published hub shows, per ticked question, this car's KR-applicable consensus
// counts with the fixed grade copy and what to check on a test drive; the KR trim item lists trim deltas. No ranking.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';

let svc: SupabaseClient;
test.beforeAll(async () => { test.setTimeout(240_000); ({ svc } = await setupPublicPages('PUBLISHED')); });

const ADVICE: Record<string, string> = { AGREEMENT: '리뷰어 대부분이 같은 평가입니다.', SOME_DISAGREEMENT: '평가가 갈립니다.', DISAGREEMENT: '리뷰어마다 크게 다릅니다.' };

test('ticking questions shows counts, grade copy and test-drive checks from the public views', async ({ page }) => {
  await page.goto(PATHS.hub);
  const list = page.locator('[data-checklist]');
  await expect(list).toBeVisible();
  await expect(list.locator('[data-check-panel]')).toHaveCount(0); // nothing until the reader asks
  await list.locator('[data-check="ride"]').check();
  const ride = list.locator('[data-check-panel="ride"]');
  const { data: r } = await svc.from('v_consensus_latest').select('pos,neu,neg,review_count,grade,insufficient').eq('generation_slug', 'g60').eq('dimension', 'RIDE').eq('scope', 'KR_APPLICABLE').maybeSingle();
  if (r && !r.insufficient) {
    await expect(ride).toContainText(`리뷰 ${r.review_count}편 중 긍정 ${r.pos} · 중립 ${r.neu} · 부정 ${r.neg}`);
    await expect(ride.locator('[data-advice]')).toContainText(ADVICE[r.grade as string]!);
  } else {
    await expect(ride.locator('[data-advice]')).toContainText('아직 리뷰가 부족합니다.');
  }
  await expect(ride).toContainText('시승 때 확인');
  await list.locator('[data-check="kr_trim"]').check();
  await expect(list.locator('[data-check-panel="kr_trim"]')).toContainText(/리뷰 차량|연결된 해외 리뷰 트림이 아직 없습니다/);
  await list.locator('[data-check="ride"]').uncheck();
  await expect(list.locator('[data-check-panel="ride"]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/총점|1위|추천 차량|승자/);
});
