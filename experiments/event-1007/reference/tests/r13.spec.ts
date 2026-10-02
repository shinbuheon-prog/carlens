import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture, pagePath, putBlock, root } from './helpers';
import { writeFileSync } from 'node:fs';

// r13: photo-led browsing — Commons photos for every car (human_checked:false until the user checks them),
// strip first, filters under it, large-photo gallery, price folded.
const pageUrl = pathToFileURL(pagePath).href;
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
type Img = { car_slug: string; image_url: string; license: string; author: string; source_page_url: string; human_checked: boolean; photo_note?: string };
const images = readJson('data/images.json') as Img[];
const cars = readJson('data/cars.json').cars as { slug: string }[];

test.describe('r13 photos and layout', () => {
  test('every car has at least 3 Commons photos with license, author and source; none shown before the user checks them', async ({ page }) => {
    for (const c of cars) expect(images.filter((i) => i.car_slug === c.slug).length, c.slug).toBeGreaterThanOrEqual(3);
    for (const i of images) {
      expect(i.human_checked).toBe(false);
      expect(i.license).toMatch(/^(CC BY(-SA)? 4\.0|CC0)$/);
      expect(i.author.trim().length).toBeGreaterThan(0);
      expect(i.source_page_url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
    // exhibited (not motor show) photos carry where they were taken
    const notes = images.filter((i) => i.photo_note);
    expect(notes.length).toBe(6);
    for (const n of notes) expect(n.photo_note).toContain('모터쇼 아님');
    await page.goto(pageUrl);
    await expect(page.locator('img')).toHaveCount(0);
  });

  test('the strip comes before the filters in 구경', async ({ page }) => {
    await page.goto(pageUrl);
    const order = await page.evaluate(() => {
      const a = document.getElementById('cards')!; const b = document.getElementById('filters')!;
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 'strip-first' : 'filters-first';
    });
    expect(order).toBe('strip-first');
  });

  test('gallery: large photo + thumbnails, clicking a thumbnail swaps the photo and its credit (FIXTURE copy)', async ({ page }, info) => {
    const fx = checkedFixture(info.outputDir);
    const im = images.map((r) => ({ ...r, human_checked: r.car_slug === 'range-rover-sport' }));
    writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'images-data', JSON.stringify(im)));
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-open-detail="range-rover-sport"]');
    const hero = page.locator('#car-detail figure.d-hero');
    const rr = images.filter((i) => i.car_slug === 'range-rover-sport');
    await expect(hero).toHaveAttribute('data-detail-photo', rr[0].image_url);
    await expect(hero).toContainText(`사진: ${rr[0].author} · ${rr[0].license}`);
    await page.click('#car-detail .d-thumb[data-thumb="2"]');
    await expect(hero).toHaveAttribute('data-detail-photo', rr[2].image_url);
    await expect(hero).toContainText(`사진: ${rr[2].author} · ${rr[2].license}`);
    await expect(page.locator('#car-detail .d-thumb[data-thumb="2"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await hero.locator('img').evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1600);
    await expect(page.locator('#car-detail [data-price-fold="range-rover-sport"]')).not.toHaveAttribute('open', '');
  });
});
