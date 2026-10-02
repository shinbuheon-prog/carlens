import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const pageUrl = pathToFileURL(path.join(root, 'reference', 'index.html')).href;
const screens = path.join(root, 'reference', 'screens');
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));

async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

async function visibleSlugs(page: Page) {
  return page.$$eval('#cards .card:not([hidden])', (cards) => cards.map((c) => (c as HTMLElement).dataset.slug));
}

test.describe('reference page (E-track, D-38~D-41)', () => {
  test('embedded data equals data/cars.json and data/trims_preview.json', async ({ page }) => {
    await page.goto(pageUrl);
    const cars = await page.$eval('#cars-data', (e) => JSON.parse(e.textContent || ''));
    const trims = await page.$eval('#trims-data', (e) => JSON.parse(e.textContent || ''));
    expect(cars).toEqual(readJson('data/cars.json'));
    expect(trims).toEqual(readJson('data/trims_preview.json'));
    expect(cars.cars).toHaveLength(8);
    expect(trims.trims.filter((t: { car_slug: string }) => t.car_slug === 'bmw-5-g60')).toHaveLength(13);
    expect(trims.trims.filter((t: { car_slug: string }) => t.car_slug === 'benz-e-w214')).toHaveLength(9);
  });

  for (const vp of [
    { name: 'desktop-1280', width: 1280, height: 800 },
    { name: 'mobile-390', width: 390, height: 844 },
  ]) {
    test(`no horizontal scroll at ${vp.width}px + screenshot`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(pageUrl);
      expect(await noHorizontalScroll(page)).toBe(true);
      await page.screenshot({ path: path.join(screens, `${vp.name}.png`), fullPage: true });
    });
  }

  test('chip filters show the matching cars', async ({ page }) => {
    await page.goto(pageUrl);
    expect(await visibleSlugs(page)).toHaveLength(8);

    await page.click('[data-chip="body"][data-value="SUV"]');
    expect((await visibleSlugs(page)).sort()).toEqual(
      ['bmw-x5', 'bmw-x7', 'defender-rangerover-sport', 'lexus-rx500h', 'taycan-xc90'].sort(),
    );

    await page.click('[data-chip="band"][data-value="1억~2억"]');
    expect((await visibleSlugs(page)).sort()).toEqual(['bmw-x5', 'bmw-x7']);

    await page.click('[data-chip="body"][data-value="전체"]');
    await page.click('[data-chip="band"][data-value="1억 미만"]');
    expect((await visibleSlugs(page)).sort()).toEqual(['benz-e-w214', 'bmw-5-g60']);
    await expect(page.locator('#result-count')).toHaveText('2개 차종');

    await page.click('[data-chip="band"][data-value="2억 이상"]');
    expect(await visibleSlugs(page)).toEqual([]);
  });

  test('"보고 싶어요" counts once per car per browser and survives reload', async ({ page }) => {
    await page.goto(pageUrl);
    const btn = page.locator('[data-interest="bmw-x5"]');
    await expect(btn).toHaveText('보고 싶어요 · 0');
    await btn.click();
    await expect(btn).toHaveText('보고 싶어요 · 1 (눌렀어요)');
    await expect(btn).toBeDisabled();
    await btn.click({ force: true });
    await expect(btn).toHaveText('보고 싶어요 · 1 (눌렀어요)');

    await page.reload();
    await expect(page.locator('[data-interest="bmw-x5"]')).toHaveText('보고 싶어요 · 1 (눌렀어요)');
    await expect(page.locator('[data-interest="bmw-x7"]')).toHaveText('보고 싶어요 · 0');
    expect(await page.evaluate(() => localStorage.getItem('carlens.interest.v1'))).toBe('{"bmw-x5":true}');
  });

  test('page still works when localStorage throws', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new Error('storage blocked'); },
      });
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pageUrl);
    await expect(page.locator('#cards .card')).toHaveCount(8);
    const btn = page.locator('[data-interest="lexus-rx500h"]');
    await btn.click();
    await expect(btn).toHaveText('보고 싶어요 · 1 (눌렀어요)');
    expect(errors).toEqual([]);
  });

  test('no network requests, sample labels, ad label, consent on notify only, mailto for contacts (D-42)', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith('file:')) external.push(r.url()); });
    await page.goto(pageUrl);

    await expect(page.locator('#consensus-map .badge.sample')).toHaveCount(4);
    await expect(page.locator('[data-contact="partner"] .badge.ad')).toHaveText('광고');
    await expect(page.locator('img')).toHaveCount(0);

    const form = page.locator('form[data-form="notify"]');
    await form.locator('input[type="email"]').fill('reader@synthetic.invalid');
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('.form-msg')).toHaveText('개인정보 수집·이용에 동의해야 신청할 수 있습니다.');
    await form.locator('input[name="consent"]').check();
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('.form-msg')).toHaveText('리허설 화면입니다. 서버로 전송되지 않았습니다.');

    // only the notify card collects an email (with consent); the other two are mailto links
    await expect(page.locator('form[data-form]')).toHaveCount(1);
    await expect(page.locator('input[name="consent"]')).toHaveCount(1);
    for (const key of ['dealer', 'partner']) {
      const card = page.locator(`[data-contact="${key}"]`);
      await expect(card.locator('input')).toHaveCount(0);
      const href = await card.locator(`a[data-mailto="${key}"]`).getAttribute('href');
      expect(href).toMatch(/^mailto:EVENT_EMAIL_PLACEHOLDER\?subject=/);
    }
    // D-43 consent wording on the notify card
    const consent = form.locator('.consent-text');
    for (const part of ['수집 항목: 이메일', '이용 목적: 알림 발송', '수집 주체: carlens 베타 운영자(개인 명의)',
                        '연락처: [행사 전용 이메일', '보유 기간: [결정 필요]', '합의·구경 화면은 그대로 이용할 수 있습니다']) {
      await expect(consent).toContainText(part);
    }

    expect(external).toEqual([]);
  });

  test('KR trim table shows 13 BMW and 9 Benz rows with source notes', async ({ page }) => {
    await page.goto(pageUrl);
    await expect(page.locator('#trim-rows tr')).toHaveCount(13);
    await expect(page.locator('#trim-source')).toContainText('BMW 코리아 공식 가격표 2026년 9월');
    await page.click('#trim-tabs .tab[data-slug="benz-e-w214"]');
    await expect(page.locator('#trim-rows tr')).toHaveCount(9);
    await expect(page.locator('#trim-source')).toContainText('VAT 여부 미확인');
    await expect(page.locator('#trim-rows tr[data-trim="E 200 AVANTGARDE"] td.num')).toHaveText('77,500,000원');
  });
});
