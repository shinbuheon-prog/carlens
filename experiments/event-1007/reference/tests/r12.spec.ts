import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture, pagePath, root } from './helpers';

// r12 (D-66): official trims/prices for coming_soon cars, read once by hand from approved official sources.
const pageUrl = pathToFileURL(pagePath).href;
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
type Trim = { car_slug: string; trim_name: string; price_krw: number | null; fuel: string | null; price_source_note: string; price_source_url?: string | null; price_source_file?: string; retrieved_at?: string };
type Car = { slug: string; status: string; entry_trim: string | null; entry_price_krw: number | null; price_band: string | null; price_source_note: string };
const trims = readJson('data/trims_preview.json').trims as Trim[];
const cars = readJson('data/cars.json').cars as Car[];
const sources = readJson('data/official_price_sources.json').sources as { brand: string; host?: string; path_prefix?: string; file?: string }[];

test.describe('r12 official trim data (D-66)', () => {
  test('every added trim cites an approved official source (URL or user-provided file), a date and the VAT basis', () => {
    const added = trims.filter((t) => !['bmw-5-g60', 'benz-e-w214'].includes(t.car_slug));
    expect(added.length).toBe(56);
    for (const t of added) {
      if (t.price_source_file) {
        expect(sources.some((s) => s.file === t.price_source_file), t.trim_name).toBe(true);
        expect(t.price_source_url ?? null).toBeNull();
        expect(t.price_source_note).toContain('부가세 포함');
        expect(t.price_krw, t.trim_name).toBeGreaterThan(0);
        continue;
      }
      const u = new URL(t.price_source_url!);
      expect(u.protocol, t.trim_name).toBe('https:');
      expect(sources.some((s) => s.host === u.hostname && (!s.path_prefix || u.pathname.startsWith(s.path_prefix))), t.trim_name).toBe(true);
      expect(t.retrieved_at, t.trim_name).toBe('2026-10-02');
      expect(t.price_krw, t.trim_name).toBeGreaterThan(0);
      if (u.hostname === 'bmwfinancial.co.kr') expect(t.price_source_note).toContain('VAT 포함');
      else expect(t.price_source_note).toContain('VAT 여부 미확인');
    }
    expect(added.filter((t) => t.car_slug === 'defender')).toHaveLength(12);
    expect(added.filter((t) => t.car_slug === 'range-rover-sport')).toHaveLength(7);
  });

  test('car entry trim/price/band follow the cheapest official trim for the cars filled from homepages', () => {
    for (const slug of ['taycan', 'xc90', 'rx-500h', 'defender', 'range-rover-sport']) {
      const c = cars.find((x) => x.slug === slug)!;
      const min = trims.filter((t) => t.car_slug === slug).sort((a, b) => a.price_krw! - b.price_krw!)[0];
      expect(c.entry_trim).toBe(min.trim_name);
      expect(c.entry_price_krw).toBe(min.price_krw);
      expect(c.price_band).toBe(min.price_krw! < 1e8 ? '1억 미만' : min.price_krw! < 2e8 ? '1억~2억' : '2억 이상');
    }
  });
});

test.describe('r12 page', () => {
  test('ladder: consensus_ready cars by default, chips add priced cars, VAT-unknown cars are hatched', async ({ page }) => {
    await page.goto(pageUrl);
    const priced = [...new Set(trims.filter((t) => t.price_krw != null).map((t) => t.car_slug))];
    await expect(page.locator('#ladder-cars [data-ladder-car]')).toHaveCount(priced.length);
    await expect(page.locator('#ladder-cars [aria-pressed="true"]')).toHaveCount(2);
    await page.click('[data-ladder-car="taycan"]');
    await expect(page.locator('#ladder-chart rect[data-car="taycan"]')).toHaveCount(8);
    await expect(page.locator('#ladder-chart rect[data-car="taycan"]').first()).toHaveAttribute('fill', 'url(#hatch-benz)');
    await expect(page.locator('#ladder-legend [data-legend="taycan"]')).toHaveText('포르쉐 타이칸 (VAT 여부 미확인)');
    await page.click('[data-ladder-car="bmw-x5"]');
    await expect(page.locator('#ladder-chart rect[data-car="bmw-x5"]').first()).toHaveAttribute('fill', 'var(--lad-bmw)');
    await page.click('[data-ladder-car="taycan"]');
    await expect(page.locator('#ladder-chart rect[data-car="taycan"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('coming_soon car with official prices: card has no numbers, detail shows 후기 준비중 and the KR price block', async ({ page }, info) => {
    await page.goto(pathToFileURL(checkedFixture(info.outputDir).page).href);   // r15: 후기 준비중 is normal-mode wording
    const card = (await page.locator('#cards .car[data-slug="xc90"]').innerText()).split('볼보 XC90').join(' ');
    expect(card).not.toMatch(/\d/);
    await page.click('[data-open-detail="xc90"]');
    const d = page.locator('#car-detail');
    await expect(d.locator('h4')).toHaveText(['사진', '영상', '후기', '한국 가격', '다음에 구경할 차']);
    await expect(d.locator('[data-pending-reviews="xc90"]')).toHaveText('후기 준비중');
    await expect(d.locator('[data-detail-ladder="xc90"] .r')).toHaveCount(3);
    await expect(d).toContainText('VAT 여부 미확인');
    await expect(d.locator('[data-price-fold="xc90"]')).not.toHaveAttribute('open', '');   // r13: folded by default
    await d.locator('[data-price-fold="xc90"] summary').click();
    await d.locator('[data-ladder-link="xc90"]').click();
    await expect(page.locator('#ladder-cars [data-ladder-car="xc90"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ladder-chart rect[data-car="xc90"]')).toHaveCount(3);
  });

  test('Land Rover prices (VAT included, extras included) show solid bars and the inclusion note in the detail panel', async ({ page }) => {
    await page.goto(pageUrl);
    await page.click('[data-open-detail="range-rover-sport"]');
    await expect(page.locator('#car-detail [data-detail-ladder="range-rover-sport"] .r')).toHaveCount(7);
    await expect(page.locator('#car-detail')).toContainText('블랙박스·하이패스·ONE CARE 포함');
    await page.click('[data-ladder-car="defender"]');
    await expect(page.locator('#ladder-chart rect[data-car="defender"]').first()).toHaveAttribute('fill', 'var(--lad-bmw)');
  });
});
