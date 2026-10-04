// Session 14 E2E (SYNTHETIC video, no network: title/channel typed, mock LLM, YouTube requests intercepted):
//   register a youtu.be link -> rights -> notes with a broken time (line error, button off) -> fixed notes -> ingest
//   -> extract (mock) -> approve in Claim Review -> public drawer shows "SYNTHETIC 채널 · 02:31 ↗" with &t=151s
//   -> first load makes 0 YouTube requests -> the player loads only after "여기서 재생" -> SOURCE_CLICK kind VIDEO_TIMESTAMP
//   -> consensus card numbers equal v_consensus_latest; no score words anywhere.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PATHS, setupPublicPages } from './public-data';
import { ensureUser, loginViaMagicLink } from './auth';
import { mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { recomputeGeneration } from '../../packages/consensus/src/recompute';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
const run = Date.now().toString(36);
const VID = `S${run}`.padEnd(11, '0').slice(0, 11);
const BANNED = /총점|1위|추천 차량|승자/;

test.beforeAll(async () => {
  test.setTimeout(240_000);
  ({ svc } = await setupPublicPages('PUBLISHED'));
});

test('video notes become a timestamped claim; the drawer links to 02:31 and loads YouTube only on click', async ({ page, context }) => {
  test.setTimeout(240_000);
  const youtube: string[] = [];
  await context.route(/youtube(-nocookie)?\.com|youtu\.be|ytimg\.com/, (route) => { youtube.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: '<html>SYNTHETIC</html>' }); });

  // 1. register (title + channel typed: the manual path, no oEmbed call) and confirm rights
  await loginViaMagicLink(page, await ensureUser('e2e-s14-editor', 'EDITOR'), '/admin/sources');
  await page.getByLabel('URL').fill(`https://youtu.be/${VID}?si=SYNTHETIC`);
  await page.waitForLoadState('networkidle'); // the form must be hydrated before the type switch re-renders the method field
  await page.getByLabel('유형').selectOption('VIDEO');
  await expect(page.getByLabel('수집 방식')).toHaveValue('MANUAL_NOTE');
  await page.getByLabel('세대').selectOption('g60');
  await page.getByLabel('국가(2자)').fill('KR');
  await page.getByLabel('매체').fill('SYNTHETIC 채널');
  await page.getByLabel('제목').fill('SYNTHETIC 5시리즈 시승기');
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByRole('status').filter({ hasText: '등록했습니다' })).toBeVisible();
  const { data: src } = await svc.from('sources').select('id,canonical_url').eq('canonical_url', `https://www.youtube.com/watch?v=${VID}`).single();
  const row = page.locator('tr', { has: page.locator(`a[href="https://www.youtube.com/watch?v=${VID}"]`) });
  await row.getByRole('button', { name: '권리 확인' }).click();

  // 2. notes: a broken time is shown with its line number and blocks the submit; fixed notes ingest
  const notes = row.locator(`[data-video-notes="${src!.id}"]`);
  await notes.fill('02:31 SYNTHETIC 3열 무릎 공간이 넉넉하다고 말함\n2:7 형식 오류');
  await expect(row.locator('[data-notes-check]')).toContainText('2행');
  await expect(row.getByRole('button', { name: '텍스트로 수집' })).toBeDisabled();
  await notes.fill('02:31 SYNTHETIC 3열 무릎 공간이 넉넉하다고 말함\n10:05 SYNTHETIC 고속 풍절음이 작다고 말함');
  await expect(row.locator('[data-notes-check]')).toContainText('시간 있는 줄 2');
  await row.getByRole('button', { name: '텍스트로 수집' }).click();
  await expect.poll(async () => (await svc.from('sources').select('status').eq('id', src!.id).single()).data!.status).toBe('INGESTED');

  // 3. extract with the mock LLM (no network), then approve in Claim Review
  const editor = { client: svc, uid: (await svc.from('users').select('id').limit(1).single()).data!.id as string };
  const llm = mockLlm((agent) => agent === 'entity'
    ? JSON.stringify({ brand: 'BMW', model: '5 Series', generation_code: 'G60', reviewed_trim: '520i', market_code: 'KR', confidence: 0.95, evidence: 'SYNTHETIC note' })
    : JSON.stringify({ review: { generation_candidate: { brand: 'BMW', model: '5 Series', code: 'G60' }, reviewed_trim_candidate: '520i', market_code: 'KR', summary: 'SYNTHETIC 시청 노트', test_conditions: {} },
      claims: [{ dimension: 'SECOND_ROW', polarity: 'POS', intensity: 2, claim_type: 'OPINION', paraphrase_ko: `SYNTHETIC ${run} 리뷰어는 뒷좌석 무릎 공간이 넉넉하다고 평가한다.`, original_excerpt: null, trim_dependent: false, confidence: 0.9, evidence: { locator_type: 'PARAGRAPH', locator_value: '1' } }] }));
  const ex = await extractSource(svc, llm, src!.id as string, editor.uid);
  expect(ex).toMatchObject({ ok: true, status: 'EXTRACTED' });
  await page.goto(`/admin/claims?source=${src!.id}`);
  await expect(page.locator('a[data-video-time]').first()).toContainText('영상 02:31');
  await page.getByRole('button', { name: '승인', exact: true }).first().click();
  await expect.poll(async () => (await svc.from('claims').select('status').eq('review_id', (ex as { review_id: string }).review_id).single()).data!.status).toBe('APPROVED');
  const { data: g60 } = await svc.from('generations').select('id').eq('slug', 'g60').single();
  await recomputeGeneration(svc, g60!.id as string, new Date().toISOString());

  // 4. public hub: 0 YouTube requests on load; the drawer shows the channel and 02:31 with &t=151s
  youtube.length = 0;
  const pub = await context.newPage();
  await pub.goto(PATHS.hub);
  await expect(pub.locator('body')).not.toContainText(BANNED);
  await pub.locator('[data-open-evidence="SECOND_ROW"]').first().click();
  const drawer = pub.locator('dialog[data-evidence-drawer][open]');
  await drawer.locator('li[data-claim]', { hasText: run }).locator('button').first().click();
  const video = drawer.locator('[data-video-evidence]').first();
  await expect(video).toContainText('SYNTHETIC 채널 · 02:31');
  await expect(video.locator('a[data-source-link]')).toHaveAttribute('href', `https://www.youtube.com/watch?v=${VID}&t=151s`);
  expect(youtube).toEqual([]); // nothing from YouTube until the reader asks
  await video.locator('[data-video-play]').click();
  await expect(video.locator('iframe')).toHaveAttribute('src', new RegExp(`youtube-nocookie\\.com/embed/${VID}\\?start=151`));
  const [popup] = await Promise.all([context.waitForEvent('page'), video.locator('a[data-source-link]').click()]);
  await popup.close();
  const sid = (await context.cookies()).find((c) => c.name === 'cl_sid')?.value;
  await expect.poll(async () => {
    const { data } = await svc.from('analytics_events').select('payload').eq('session_id', sid!).eq('event_name', 'SOURCE_CLICK');
    return (data ?? []).map((e) => (e.payload as { kind?: string }).kind);
  }, { timeout: 10_000 }).toContain('VIDEO_TIMESTAMP');
});

test('consensus card: numbers come from v_consensus_latest; unpublished cars have no card; no score words', async ({ request }) => {
  const res = await request.get(`${PATHS.hub}/consensus-card.svg`);
  expect(res.status()).toBe(200);
  expect(res.headers()['x-robots-tag']).toBe('noindex');
  const svg = await res.text();
  expect(svg).not.toMatch(BANNED);
  const { data: rows } = await svc.from('v_consensus_latest').select('dimension,pos,neu,neg,review_count,insufficient').eq('generation_slug', 'g60').eq('scope', 'GLOBAL');
  expect(rows!.length).toBeGreaterThan(0);
  for (const r of rows!) {
    const m = svg.match(new RegExp(`<g data-dim="${r.dimension}">[\\s\\S]*?</g>`));
    expect(m, r.dimension).toBeTruthy();
    expect(m![0]).toContain(`+${r.pos} · ${r.neu} · −${r.neg} (${r.review_count}편)`);
  }
  expect((await request.get('/cars/porsche/cayenne/consensus-card.svg')).status()).toBe(404);
});
