// Session 9 E2E (the V1 flow end to end, SYNTHETIC data, mock LLMs, isolated generation so the gate can pass):
//   fixtures -> extract -> claims approved -> match + mapping -> FACT verified -> recompute -> Writer draft
//   -> (UI, ADMIN) FACT_CHECK -> RIGHTS_CHECK -> REVIEW_REQUIRED -> approve -> publish -> public URL 200 + VIEW event.
import { expect, test } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm, RESPONSES } from '../db/synthetic';
import { writerLlm } from '../db/gate-ready';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { runMatcher, ALL_DIMENSIONS } from '../../apps/web/src/lib/agents/matcher';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { confirmMapping } from '../../apps/web/src/lib/mappings/service';
import { markVerified, verifyClaim } from '../../apps/web/src/lib/vehicles/service';
import { createDraft } from '../../apps/web/src/lib/content/service';
import { recomputeGeneration } from '../../packages/consensus/src/recompute';
import { ensureUser, loginViaMagicLink } from './auth';

test.describe.configure({ mode: 'serial' });
let svc: SupabaseClient;
let contentId: string;
let publicPath: string;
const tag = Date.now().toString(36);

test.beforeAll(async () => {
  test.setTimeout(300_000);
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  process.env.LLM_MODEL_WRITE = 'claude-sonnet-5-5';
  svc = service();
  const ed = await signedIn('e2e-editor-data', 'EDITOR');
  // isolated SYNTHETIC generation with one verified KR trim (shared g60/w214 keep unmapped test reviews)
  const one = async <T,>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) => { const r = await p; if (r.error || !r.data) throw new Error(r.error?.message ?? 'no row'); return r.data; };
  const b = await one(svc.from('brands').insert({ name: `SYNTHETIC E2E ${tag}`, name_ko: 'SYNTHETIC 브랜드', slug: `syn-e2e-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const v = await one(svc.from('vehicles').insert({ brand_id: b.id, model_name: `SYNTHETIC Sedan ${tag}`, model_name_ko: 'SYNTHETIC 세단', slug: `syn-sedan-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const code = `E2E${tag.slice(-5).toUpperCase()}`;
  const g = await one(svc.from('generations').insert({ vehicle_id: v.id, code, slug: `syn-e2e-gen-${tag}` }).select('id,slug').single()) as { id: string; slug: string };
  const official = await one(svc.from('sources').insert({ source_type: 'OFFICIAL', canonical_url: `https://price-list.fixture.invalid/e2e-${tag}`, url_hash: `e2e-official-${tag}`, ingestion_method: 'MANUAL_NOTE', rights_status: 'LINK_ONLY', country_code: 'KR' }).select('id').single()) as { id: string };
  const kr = await one(svc.from('trims').insert({ generation_id: g.id, market_code: 'KR', name: 'SYNTHETIC KR Trim', active: true, official_source_id: official.id }).select('id').single()) as { id: string };
  await markVerified(ed.client, ed.uid, kr.id);

  // 8 sources (4 fixtures × 2, distinct publishers): the entity parser points at the isolated generation;
  // the first one also states one FACT that the editor verifies against the official price list
  const base = fixtures();
  const factClaim = { dimension: 'VALUE', polarity: 'NEU', intensity: 1, claim_type: 'FACT', paraphrase_ko: 'SYNTHETIC: 리뷰는 시승 차량의 기본 가격을 언급한다.', original_excerpt: null, trim_dependent: false, confidence: 0.9, evidence: { locator_type: 'PARAGRAPH', locator_value: '1' } };
  for (let i = 0; i < 8; i++) {
    const f = base[i % 4]!;
    const copy = { ...f, fm: { ...f.fm, publisher: `SYNTHETIC Journal E2E ${i}`, generation_slug: g.slug } };
    const llm = mockLlm((agent, fx) => {
      const r = RESPONSES[fx!]!;
      if (agent === 'entity') return JSON.stringify({ ...(r.entity as object), generation_code: code });
      const ex = r.extract as { claims: unknown[] };
      return JSON.stringify(i === 0 ? { ...ex, claims: [...ex.claims, factClaim] } : ex);
    });
    const ex = await extractSource(svc, llm, await ingestFixture(ed, svc, copy, `e2e9-${tag}-${i}`), ed.uid);
    if (!ex.ok || ex.status !== 'EXTRACTED') throw new Error(`setup: extraction ${i} -> ${JSON.stringify(ex)}`); // fail loudly, not at the gate
    const { data: cl } = await svc.from('claims').select('id,claim_type').eq('review_id', ex.review_id);
    for (const c of cl!) {
      const d = await decideClaim(ed.client, svc, ed.uid, c.id as string, 'APPROVED', null);
      if (!d.ok) throw new Error(JSON.stringify(d));
      if (c.claim_type === 'FACT') await verifyClaim(ed.client, ed.uid, c.id as string, { result: 'VERIFIED', method: 'OEM_DOC', evidence_source_id: official.id });
    }
    await runMatcher(svc, ex.review_id);
    const { data: rv } = await svc.from('reviews').select('status').eq('id', ex.review_id).single();
    if (rv!.status !== 'MAPPED') {
      const m = await confirmMapping(ed.client, svc, ed.uid, { review_id: ex.review_id, review_trim_id: kr.id, kr_trim_id: kr.id, equivalence: 'SAME', dimensions: Object.fromEntries(ALL_DIMENSIONS.map((x) => [x, 'APPLICABLE'])) });
      if (!m.ok) throw new Error(JSON.stringify(m));
    }
  }
  await recomputeGeneration(svc, g.id, new Date().toISOString());
  const d = await createDraft(svc, writerLlm(), { page_type: 'VEHICLE_HUB', generations: [g.slug] }, ed.uid);
  if (!d.ok) throw new Error(JSON.stringify(d));
  contentId = d.content_id;
  publicPath = d.canonical_path;
});

test('admin moves the draft through review, approves it and publishes; the public page answers 200 and records a VIEW', async ({ browser }) => {
  test.setTimeout(180_000);
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
  const page = await ctx.newPage();
  await loginViaMagicLink(page, await ensureUser('e2e-s09-admin', 'ADMIN'), `/admin/publish?id=${contentId}`);
  const detail = page.locator(`[data-detail="${contentId}"]`);
  await expect(detail.locator('[data-status]')).toHaveText('DRAFT');
  await expect(page.locator(`[data-state="DRAFT"] [data-content="${contentId}"]`)).toBeVisible();

  for (const [label, next] of [['인용 검사로', 'FACT_CHECK'], ['권리 확인으로', 'RIGHTS_CHECK'], ['승인 요청', 'REVIEW_REQUIRED']] as const) {
    await detail.getByRole('button', { name: label }).click();
    await expect(detail.locator('[data-status]')).toHaveText(next);
  }
  await expect(detail.locator('[data-gate]')).toHaveText('승인만 남음');
  await expect(detail.locator('[data-check="APPROVAL_HASH"]')).toHaveAttribute('data-passed', 'false');
  await detail.getByRole('button', { name: '승인', exact: true }).click();
  await expect(detail.locator('[data-status]')).toHaveText('APPROVED');
  await expect(detail.locator('[data-approvals] li')).toHaveCount(1);
  await expect(detail.locator('[data-gate]')).toHaveText('모든 조건 충족');

  await detail.getByRole('button', { name: '웹에 게시' }).click();
  await expect(detail.locator('[data-status]')).toHaveText('PUBLISHED');
  await expect(page.locator(`[data-state="PUBLISHED"] [data-content="${contentId}"]`)).toBeVisible();
  const { data: pubs } = await svc.from('publications').select('status,idempotency_key').eq('content_id', contentId);
  expect(pubs!.map((p) => p.status)).toEqual(['PUBLISHED']);

  // the public page (anonymous visitor)
  const visitor = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  const res = await visitor.goto(publicPath);
  expect(res!.status()).toBe(200);
  await expect(visitor.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  const sid = (await visitor.context().cookies()).find((c) => c.name === 'cl_sid')?.value;
  expect(sid).toBeTruthy();
  await expect.poll(async () => {
    const { data } = await svc.from('analytics_events').select('event_name').eq('session_id', sid!).eq('content_id', contentId);
    return (data ?? []).map((e) => e.event_name);
  }, { timeout: 15_000 }).toContain('VIEW');
  const sitemap = await (await visitor.request.get('/sitemap.xml')).text();
  expect(sitemap).toContain(publicPath);
});

test('an EDITOR sees the queue but cannot approve or publish', async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3000' })).newPage();
  await loginViaMagicLink(page, await ensureUser('e2e-s09-editor', 'EDITOR'), `/admin/publish?id=${contentId}`);
  await expect(page.getByRole('heading', { name: 'Publish Queue' })).toBeVisible();
  expect((await page.request.post('/api/v1/admin/approvals', { data: { content_id: contentId, decision: 'APPROVE' } })).status()).toBe(403);
  expect((await page.request.post('/api/v1/admin/publications', { data: { content_id: contentId }, headers: { 'Idempotency-Key': `e2e-editor-${tag}` } })).status()).toBe(403);
  expect((await page.request.get(`/api/v1/admin/publish-gate/${contentId}`)).status()).toBe(200);
});
