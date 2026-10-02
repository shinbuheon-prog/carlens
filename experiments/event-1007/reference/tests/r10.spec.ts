import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture, pagePath, root } from './helpers';

// r10 (D-54~D-58): spec cards, sample flag, evidence path panel, source country, split bars,
// price ladder, video placeholder, demo section. FIXTURE copies only.
const pageUrl = pathToFileURL(pagePath).href;
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));

test.describe('r10 reference page', () => {
  test('coming_soon cards show a spec card (name, body, fuel, 준비중); ready cards wait for a checked photo (D-54)', async ({ page }) => {
    await page.goto(pageUrl);
    const comingSoon = (readJson('data/cars.json').cars as { slug: string; status: string }[]).filter((c) => c.status === 'coming_soon');
    for (const c of comingSoon) await expect(page.locator(`[data-spec="${c.slug}"]`)).toContainText('준비중');
    await expect(page.locator('[data-spec]')).toHaveCount(10);   // r11: cars without a checked photo all use the spec card
    const taycan = page.locator('[data-spec="taycan"]');
    await expect(taycan).toContainText('포르쉐 타이칸');
    await expect(taycan).toContainText('차체 세단');
    await expect(page.locator('#cards .car[data-slug="taycan"]')).toContainText('전기');   // r11: fuel moved to the line under the photo
    await expect(taycan).toContainText('준비중');
    await expect(page.locator('#cards .car[data-slug="xc90"]')).toContainText('마일드 하이브리드·PHEV');   // r12: Volvo page
    await expect(page.locator('#cards .car[data-slug="bmw-5-g60"] .ph')).toContainText('사진 준비중');
    await expect(page.locator('img')).toHaveCount(0);             // all six photos are human_checked:false
  });

  // r15 (D-75): with no checked review at all the page is in rehearsal mode and the flag is not shown either
  test('"예시 · 원문 대조 전" flag lists the cars without checked reviews and disappears when both are checked', async ({ page }, info) => {
    const flag = page.locator('[data-sample-flag]');
    const one = checkedFixture(path.join(info.outputDir, 'one'), { onlyCar: 'bmw-5-g60' });
    await page.goto(pathToFileURL(one.page).href);
    await expect(flag).toBeVisible();
    await expect(flag).toContainText('예시 · 원문 대조 전');
    await expect(flag).toContainText('벤츠 E클래스');
    await expect(flag).not.toContainText('BMW 5시리즈');
    const fx = checkedFixture(path.join(info.outputDir, 'both'));
    await page.goto(pathToFileURL(fx.page).href);
    await expect(flag).toBeHidden();
    await page.goto(pageUrl);
    await expect(flag).toBeHidden();
    await expect(page.locator('#rehearsal-notice')).toBeVisible();
  });

  test('evidence path panel: claim -> source -> original link -> check status, from reviews.json rows only (FIXTURE)', async ({ page }, info) => {
    const fx = checkedFixture(info.outputDir);
    await page.goto(pathToFileURL(fx.page).href);
    await expect(page.locator('#consensus-meta')).toContainText('국내 2 · 해외 1 · 국가 미기재 1');
    await expect(page.locator('#evidence')).toBeHidden();
    await page.click('[data-cell="공통 특장점"] [data-dimension="RIDE"] [data-evidence="RIDE"]');
    const panel = page.locator('#evidence');
    await expect(panel).toBeVisible();
    await expect(panel.locator('h3')).toHaveText('근거 경로 · 승차감');
    const items = panel.locator('.ev-path > li');
    await expect(items).toHaveCount(3);
    const first = items.first();
    await expect(first.locator('.ev-steps > li b')).toHaveText(['주장', '출처', '원문 링크', '확인 상태']);
    await expect(first).toContainText('FIXTURE 출처1: 승차감이 편안하다는 요약');
    await expect(first.locator('a')).toHaveAttribute('href', 'https://fixture.invalid/bmw-5-g60-1');
    await expect(first.locator('[data-check="after"]')).toContainText('원문 대조 후 (사람 확인 · 2026-10-02)');
    await expect(panel.locator('[data-country="KR"]')).toHaveCount(2);
    await expect(panel.locator('[data-country="INT"]')).toHaveCount(1);
    await panel.locator('button', { hasText: '닫기' }).click();
    await expect(panel).toBeHidden();
    // mixed item: colour bar plus number labels
    const mixed = page.locator('[data-cell="엇갈리는 평가"] [data-dimension="HANDLING"]');
    await expect(mixed.locator('.split')).toHaveAttribute('aria-label', '좋다 1 · 아쉽다 1');
    await expect(mixed.locator('.num-label')).toHaveText('좋다 1 · 아쉽다 1');
    await expect(page.locator('[data-cell="공통 특장점"] [data-dimension="RIDE"] .num-label')).toHaveText('좋다 3');
    const pos = await page.locator('.split .p').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(pos).toBe('rgb(25, 158, 112)');
    await page.click('#consensus-tabs [data-slug="benz-e-w214"]');
    await expect(page.locator('#consensus-meta')).toContainText('국내 2 · 해외 1');
    await expect(page.locator('#evidence')).toBeHidden();
  });

  test('price ladder: 22 bars from trims_preview.json, BMW blue, Benz hatched, one axis, legend and VAT note', async ({ page }) => {
    await page.goto(pageUrl);
    const trims = readJson('data/trims_preview.json').trims as { car_slug: string; price_krw: number }[];
    // r12: the ladder starts with the consensus_ready cars; other priced cars are added with chips
    await expect(page.locator('#ladder-chart [data-ladder-trim]')).toHaveCount(trims.filter((t) => ['bmw-5-g60', 'benz-e-w214'].includes(t.car_slug)).length);
    await expect(page.locator('#ladder-chart rect[data-car="bmw-5-g60"]')).toHaveCount(13);
    await expect(page.locator('#ladder-chart rect[data-car="bmw-5-g60"]').first()).toHaveAttribute('fill', 'var(--lad-bmw)');
    await expect(page.locator('#ladder-chart rect[data-car="benz-e-w214"]').first()).toHaveAttribute('fill', 'url(#hatch-benz)');
    await expect(page.locator('#ladder-chart svg.chart')).toHaveCount(1);
    await expect(page.locator('#ladder-legend [data-legend]')).toHaveText(['BMW 5시리즈 (VAT 포함)', '벤츠 E클래스 (VAT 여부 미확인)']);
    await expect(page.locator('#price-ladder')).toContainText('VAT 여부 미확인');
    await expect(page.locator('#price-ladder')).toContainText('막대 길이는 가격만 나타내며 평가가 아닙니다');
    // bar end values in 백만원
    await expect(page.locator('[data-ladder-trim="520i"] text').last()).toHaveText('72.0');
    const colors = await page.evaluate(() => {
      const l = document.getElementById('price-ladder')!;
      const dark = getComputedStyle(l).getPropertyValue('--lad-tx').trim();
      l.setAttribute('data-theme', 'light');
      const light = getComputedStyle(l).getPropertyValue('--lad-tx').trim();
      return { dark, light, bmw: getComputedStyle(l).getPropertyValue('--lad-bmw').trim(), benz: getComputedStyle(l).getPropertyValue('--lad-benz').trim() };
    });
    expect(colors).toEqual({ dark: '#eef1f6', light: '#1b2230', bmw: '#3987e5', benz: '#d95926' });
  });

  test('video slot says 영상 준비중 when verified_sources.json has no YouTube rows (D-55)', async ({ page }, info) => {
    await page.goto(pathToFileURL(checkedFixture(info.outputDir).page).href);   // r15: the consensus panel exists in normal mode only
    await expect(page.locator('#media-slot [data-video-pending]')).toContainText('영상 준비중');
    await expect(page.locator('#media-slot iframe, #media-slot img')).toHaveCount(0);
  });

  test('demo section: 출처 → 주장 → 근거 → 한국 트림 → 합의, no count or rate numbers (D-58)', async ({ page }) => {
    await page.goto(pageUrl);
    await expect(page.locator('#demo .flow li b')).toHaveText(['출처', '주장', '근거', '한국 트림', '합의']);
    const text = await page.locator('#demo').innerText();
    expect(text).not.toMatch(/\d+\s*(건|명|곳|%|배|원|대)/);
    await expect(page.locator('#demo a[href="#join"]')).toHaveCount(1);
    await expect(page.locator('#demo a[href^="mailto:"]')).toHaveCount(0);
  });

  test('a checked photo shows author, license, source link and changes (FIXTURE, D-54)', async ({ page }, info) => {
    const fx = checkedFixture(info.outputDir, { photo: true });
    const external: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith('file:')) external.push(r.url()); });
    await page.goto(pathToFileURL(fx.page).href);
    const card = page.locator('#cards .car[data-slug="bmw-5-g60"]');
    await expect(card.locator('img[data-image="bmw-5-g60"]')).toHaveAttribute('src', 'assets/bmw-g60-520i-1x7a2443.webp');
    await expect(card.locator('a.photo-src')).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:BMW_G60_520i_1X7A2443.jpg');
    await page.click('[data-open-detail="bmw-5-g60"]');
    const detail = page.locator('#car-detail');
    await expect(detail).toContainText('사진: Alexander-93 · CC BY-SA 4.0 · 출처 · 수정: 1600px로 축소, WebP 변환');
    await expect(detail.locator('.credit a')).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:BMW_G60_520i_1X7A2443.jpg');
    await expect(page.locator('#media-slot figure.pic')).toContainText('CC BY-SA 4.0');
    expect(await page.locator('img').first().evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeLessThanOrEqual(1600);
    expect(external).toEqual([]);
  });

  test('photo files: at least 3 WebP files per car, listed in images.json with credit and human_checked:false', () => {
    const images = readJson('data/images.json') as { car_slug: string; image_url: string; human_checked: boolean; license: string; author: string; source_page_url: string }[];
    for (const slug of ['bmw-5-g60', 'benz-e-w214']) expect(images.filter((i) => i.car_slug === slug).length).toBeGreaterThanOrEqual(3);
    for (const im of images) {
      expect(im.human_checked).toBe(false);
      expect(im.license).toBeTruthy();
      expect(im.author).toBeTruthy();
      expect(im.source_page_url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      const buf = readFileSync(path.join(root, 'reference', im.image_url));
      expect(buf.subarray(0, 4).toString()).toBe('RIFF');
      expect(buf.subarray(8, 12).toString()).toBe('WEBP');
    }
  });
});
