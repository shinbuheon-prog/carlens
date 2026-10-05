// Session 3 E2E: /admin guard (signed out -> /login, non-editor -> 403), magic-link login,
// Source Inbox register -> rights -> ingest from a local static page -> INGESTED; robots block -> MANUAL_TEXT fallback.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { ensureUser, loginViaMagicLink } from './auth';

let server: Server;
let base = '';
const run = Date.now().toString(36);

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /blocked\n'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<title>FIXTURE E2E review</title><article><p>FIXTURE paragraph about ride.</p><p>FIXTURE paragraph about the screen.</p></article>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => new Promise<void>((r) => server.close(() => r())));

test('signed out: /admin redirects to /login; the admin API answers 401', async ({ page, request }) => {
  await page.goto('/admin/sources');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fsources/);
  await expect(page.getByRole('heading', { name: 'carlens 관리자 로그인' })).toBeVisible();
  const r = await request.post('/api/v1/admin/sources', { data: { url: 'https://example.invalid/x' } });
  expect(r.status()).toBe(401);
});

test('signed in without an editor role: /admin is 403 and the API is 403', async ({ page }) => {
  const email = await ensureUser('e2e-outsider', null);
  await loginViaMagicLink(page, email, '/admin');
  const resp = await page.goto('/admin');
  expect(resp!.status()).toBe(403);
  await expect(page.getByRole('heading', { name: '403 · 권한이 없습니다' })).toBeVisible();
  const api = await page.request.post('/api/v1/admin/sources', { data: { url: `${base}/x`, source_type: 'ARTICLE', ingestion_method: 'ARTICLE' } });
  expect(api.status()).toBe(403);
});

test('editor: register -> rights -> ingest -> INGESTED; robots-blocked URL -> fetch_error + MANUAL_TEXT', async ({ page }) => {
  const email = await ensureUser('e2e-s03-editor', 'EDITOR');
  await loginViaMagicLink(page, email, '/admin/sources');
  await expect(page.getByRole('heading', { name: 'Source Inbox' })).toBeVisible();

  const register = async (url: string) => {
    await page.getByLabel('URL').fill(url);
    await page.getByLabel('세대').selectOption('g60');
    await page.getByLabel('국가(2자)').fill('US');
    await page.getByRole('button', { name: '등록', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '등록했습니다' })).toBeVisible();
  };
  const row = (url: string) => page.locator('tr[data-source-id]').filter({ hasText: url });

  const okUrl = `${base}/review-${run}`;
  await register(okUrl);
  await expect(row(okUrl)).toHaveAttribute('data-status', 'NEW');
  // duplicate (tracking param + trailing slash) -> 409 message
  await page.getByLabel('URL').fill(`${okUrl}/?utm_source=e2e`);
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '이미 등록된 URL입니다.' })).toBeVisible();

  await row(okUrl).getByRole('button', { name: '권리 확인' }).click();
  await expect(row(okUrl)).toHaveAttribute('data-status', 'RIGHTS_CHECK');
  await row(okUrl).getByRole('button', { name: 'Ingest' }).click();
  await expect(row(okUrl)).toHaveAttribute('data-status', 'INGESTED');
  await expect(row(okUrl)).toContainText('FIXTURE E2E review');

  const blocked = `${base}/blocked/review-${run}`;
  await register(blocked);
  await row(blocked).getByRole('button', { name: '권리 확인' }).click();
  await row(blocked).getByRole('button', { name: 'Ingest' }).click();
  await expect(row(blocked).locator('[data-fetch-error]')).toContainText('ROBOTS_DISALLOWED');
  await expect(row(blocked).locator('[data-fetch-error]')).toContainText('LINK_ONLY 권장');
  await row(blocked).getByLabel('본문 붙여 넣기 (MANUAL_TEXT)').fill('FIXTURE pasted paragraph.\n\nFIXTURE second paragraph.');
  await row(blocked).getByRole('button', { name: '텍스트로 수집' }).click();
  await expect(row(blocked)).toHaveAttribute('data-status', 'INGESTED');
  await expect(row(blocked)).toContainText('MANUAL_TEXT');
});
