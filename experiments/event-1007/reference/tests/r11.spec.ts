import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkedFixture, pagePath, putBlock, root } from './helpers';

// r11 (D-61~D-65): browse strip, detail panel, next car, dream garage, price bands, country view, event names.
const pageUrl = pathToFileURL(pagePath).href;
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
const screens = path.join(root, 'reference', 'screens');
type Car = { slug: string; model: string; brand: string; body: string[]; body_status: string; fuel: string[] | null; fuel_status: string | null; price_band: string | null; status: string };
const cars = readJson('data/cars.json').cars as Car[];

function trackExternal(page: Page) {
  const external: string[] = [];
  page.on('request', (r) => { if (!/^(file|data):/.test(r.url())) external.push(r.url()); });
  return external;
}
// a copy of the page where the first three photos (BMW) and the fourth (Benz) are human_checked
function photoPage(dir: string) {
  const fx = checkedFixture(dir);
  const im = (readJson('data/images.json') as object[]).map((r, i) => ({ ...r, human_checked: i <= 3 }));
  writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'images-data', JSON.stringify(im)));
  writeFileSync(path.join(fx.data, 'images.json'), JSON.stringify(im));
  return fx;
}

test.describe('r11 browse strip', () => {
  for (const vp of [{ w: 1280, h: 900, cols: 3 }, { w: 768, h: 1024, cols: 2 }, { w: 375, h: 812, cols: 1.2 }]) {
    test(`strip shows ${vp.cols} columns at ${vp.w}px, 16px corners, 8px gap, no page scroll + screenshot`, async ({ page }) => {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto(pageUrl);
      const m = await page.evaluate(() => {
        const strip = document.getElementById('cards')!;
        const cards = [...strip.querySelectorAll('.car')] as HTMLElement[];
        const a = cards[0].getBoundingClientRect(); const b = cards[1].getBoundingClientRect();
        return { strip: strip.clientWidth, card: a.width, gap: Math.round(b.left - a.right), radius: getComputedStyle(cards[0]).borderTopLeftRadius,
          page: document.documentElement.scrollWidth <= window.innerWidth, scrolls: strip.scrollWidth > strip.clientWidth };
      });
      expect(m.page).toBe(true);
      expect(m.scrolls).toBe(true);
      expect(m.gap).toBe(8);
      expect(m.radius).toBe('16px');
      // CSS: 3 cols = (W-16)/3, 2 cols = (W-8)/2, 1.2 cols = (W-8)/1.2
      expect(Math.abs((m.strip - (vp.cols === 3 ? 16 : 8)) / m.card - vp.cols)).toBeLessThan(0.05);
      await page.locator('#browse').screenshot({ path: path.join(screens, `r11-browse-${vp.w}.png`) });
    });
  }

  test('cards: spec card without a checked photo, one line of name/body/fuel, no counts, no ranking badges', async ({ page }) => {
    const external = trackExternal(page);
    await page.goto(pageUrl);
    const x5 = page.locator('#cards .car[data-slug="bmw-x5"]');
    await expect(x5.locator('[data-spec]')).toContainText('BMW X5');
    await expect(x5.locator('[data-spec]')).toContainText('차체 SUV');
    await expect(x5.locator('[data-spec]')).toContainText('준비중');
    await expect(x5.locator('.line')).toHaveText('BMW X5 · SUV · 가솔린·디젤·PHEV');   // r12: fuels from the BMW price list (trim-name rule)
    await expect(x5).not.toContainText('가격·후기 준비중');   // r15 (D-75): rehearsal mode has no review wording on cards
    await expect(page.locator('#cards .pill.ok')).toHaveCount(0);
    await expect(page.locator('#cards a[data-open]')).toHaveCount(0);
    await expect(x5.locator('.pcount')).toBeHidden();
    await expect(x5.locator('[data-interest]')).toHaveText('보고 싶어요');
    // coming_soon cards: no digits besides the model name, no ranking or popularity words
    for (const c of cars.filter((x) => x.status === 'coming_soon')) {
      const t = (await page.locator(`#cards .car[data-slug="${c.slug}"]`).innerText()).split(c.model).join(' ');
      expect(t, c.slug).not.toMatch(/\d/);
      expect(t, c.slug).not.toMatch(/인기|추천|순위|점수/);
    }
    await expect(page.locator('#cards .bookmark')).toHaveCount(10);
    await expect(page.locator('#cards .bookmark').first()).toHaveAttribute('aria-label', 'BMW 5시리즈 G60 나의 차고에 저장');
    expect(external).toEqual([]);
  });

  test('photos: 1 checked photo = one big photo, 3 = mosaic, count badge, credit only in the detail panel (FIXTURE)', async ({ page }, info) => {
    const fx = photoPage(info.outputDir);
    const external = trackExternal(page);
    await page.goto(pathToFileURL(fx.page).href);
    const g60 = page.locator('#cards .car[data-slug="bmw-5-g60"]');
    await expect(g60.locator('.mosaic.n3 img')).toHaveCount(3);
    await expect(g60.locator('.pcount')).toHaveText('사진 3장');
    await expect(page.locator('#cards .car[data-slug="benz-e-w214"] .mosaic.n1 img')).toHaveCount(1);
    await expect(g60.locator('a.photo-src')).toHaveText('사진 출처');
    await expect(g60).not.toContainText('CC BY-SA');
    const overlay = await g60.locator('.pcount').evaluate((e) => getComputedStyle(e).color);
    expect(overlay).toBe('rgb(255, 255, 255)');
    await expect(g60.locator('.shade')).toHaveCount(1);
    await g60.locator('[data-open-detail]').click();
    // r13: one large photo + thumbnails, each with its credit
    await expect(page.locator('#car-detail figure')).toHaveCount(1);
    await expect(page.locator('#car-detail .d-thumb')).toHaveCount(3);
    await expect(page.locator('#car-detail figure')).toContainText('CC BY-SA 4.0');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('#browse').screenshot({ path: path.join(screens, 'r11-browse-photos-375.png') });
    expect(external).toEqual([]);
  });
});

test.describe('r11 detail panel and next car (D-63)', () => {
  // r15: normal mode (BMW checked, Benz still without checked rows) keeps the full panel; rehearsal is in r15.spec.ts
  test('ready car: photo → video → liked → split (sample badge) → KR price → next cars', async ({ page }, info) => {
    await page.goto(pathToFileURL(checkedFixture(info.outputDir, { onlyCar: 'bmw-5-g60' }).page).href);
    await page.click('[data-open-detail="benz-e-w214"]');
    const d = page.locator('#car-detail');
    await expect(d).toBeVisible();
    await expect(page.locator('#detail-title')).toBeFocused();
    await expect(d.locator('h4')).toHaveText(['사진', '영상', '사람들이 좋아한 것', '갈린 것', '한국 가격', '다음에 구경할 차']);
    await expect(d.locator('[data-expert-pending]')).toHaveText('영상 후기 준비중');
    await expect(d.locator('[data-video-pending]')).toContainText('영상 준비중');
    await expect(d.locator('[data-detail-sample]')).toHaveCount(2);
    await expect(d.locator('[data-detail-sample]').first()).toContainText('예시 · 원문 대조 전');
    await expect(d.locator('[data-detail-ladder="benz-e-w214"] .r')).toHaveCount(9);
    await expect(d).toContainText('VAT 여부 미확인');
    await expect(d.locator('[data-ladder-link]')).toHaveAttribute('href', '#price-ladder');
    await expect(d.locator('[data-country-view]')).toHaveCount(0);           // no source_country values -> hidden
  });

  test('coming_soon car without official prices: only "가격·후기 준비중", no values (FIXTURE copy)', async ({ page }, info) => {
    // r12: every car now has official prices, so a copy without Defender trims stands in for the "no price yet" case
    const fx = checkedFixture(info.outputDir);
    const t = readJson('data/trims_preview.json');
    t.trims = t.trims.filter((x: { car_slug: string }) => x.car_slug !== 'defender');
    writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'trims-data', JSON.stringify(t)));
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-open-detail="defender"]');
    const d = page.locator('#car-detail');
    await expect(d.locator('h4')).toHaveText(['사진', '영상', '후기와 가격', '다음에 구경할 차']);
    await expect(d.locator('[data-pending="defender"]')).toHaveText('가격·후기 준비중');
    await expect(d.locator('.mini-ladder')).toHaveCount(0);
    const body = (await d.innerText()).split('랜드로버 레인지로버 스포츠').join(' ').split('랜드로버 디펜더').join(' ').split('볼보 XC90').join(' ');
    expect(body).not.toMatch(/\d/);
  });

  test('next car: 2-3 cards from discovery_edges.json, click moves the panel, price-ladder link only between priced models', async ({ page }) => {
    const external = trackExternal(page);
    await page.goto(pageUrl);
    await page.click('[data-open-detail="bmw-5-g60"]');
    const nexts = page.locator('#car-detail [data-next]');
    await expect(nexts).toHaveCount(3);
    await expect(page.locator('#car-detail [data-next="benz-e-w214"]')).toContainText('같은 차체(세단)');
    await expect(page.locator('#car-detail [data-compare-ladder]')).toHaveCount(3);   // r12: 7시리즈 and Taycan now have official prices
    await expect(page.locator('#car-detail [data-compare-ladder="benz-e-w214"]')).toContainText('VAT 여부 미확인 포함');
    await expect(page.locator('#car-detail [data-compare-ladder="bmw-7"]')).not.toContainText('VAT 여부 미확인');
    await page.click('#car-detail [data-next="bmw-7"]');
    await expect(page.locator('#detail-title')).toHaveText('BMW 7시리즈');
    await expect(page.locator('#car-detail [data-compare-ladder]')).toHaveCount(3);
    const names = await page.evaluate(() => (window as unknown as { carlensSignals: { list(): { name: string }[] } }).carlensSignals.list().map((s) => s.name));
    expect(names).toEqual(['VEHICLE_VIEW', 'NEXT_CAR', 'VEHICLE_VIEW']);
    expect(external).toEqual([]);
  });

  test('discovery_edges.json: cars.json slugs only, 2-3 per car, every reason is a fact in cars.json', () => {
    const { edges } = readJson('data/discovery_edges.json') as { edges: { from_slug: string; to_slug: string; reason_ko: string }[] };
    const by = Object.fromEntries(cars.map((c) => [c.slug, c]));
    const FUEL: Record<string, string> = { gasoline: '가솔린', diesel: '디젤', phev: 'PHEV', electric: '전기', hybrid: '하이브리드' };
    for (const c of cars) {
      const n = edges.filter((e) => e.from_slug === c.slug).length;
      expect(n, c.slug).toBeGreaterThanOrEqual(2);
      expect(n, c.slug).toBeLessThanOrEqual(3);
    }
    for (const e of edges) {
      const a = by[e.from_slug]; const b = by[e.to_slug];
      expect(a && b && a !== b, `${e.from_slug}->${e.to_slug}`).toBeTruthy();
      expect(e.reason_ko).not.toMatch(/좋|추천|인기|비슷한 느낌|어울|취향|더 |최고|만족/);
      for (const part of e.reason_ko.split(' · ')) {
        const m = part.match(/^같은 (브랜드|차체|연료|연료 구성|금액대)\((.+?)(, 공식 확인 전)?\)$/);
        expect(m, part).not.toBeNull();
        const [, kind, value, unofficial] = m!;
        if (kind === '브랜드') expect(a.brand === value && b.brand === value, part).toBe(true);
        if (kind === '금액대') expect(a.price_band === value && b.price_band === value, part).toBe(true);
        if (kind === '차체') {
          expect(a.body.includes(value) && b.body.includes(value), part).toBe(true);
          expect(!!unofficial, part).toBe([a, b].some((x) => x.body_status !== '사용자 제공 값'));
        }
        if (kind === '연료' || kind === '연료 구성') {
          const ko = (c: Car) => (c.fuel || []).map((f) => FUEL[f]);
          if (kind === '연료') expect(ko(a).includes(value) && ko(b).includes(value), part).toBe(true);
          else expect(ko(a).join('·') === value && ko(b).join('·') === value, part).toBe(true);
          expect(!!unofficial, part).toBe([a, b].some((x) => (x.fuel_status || '').includes('공식 확인 전')));
        }
      }
    }
  });

  test('country view appears only with source_country on checked reviews, else hidden (FIXTURE)', async ({ page }, info) => {
    const fx = checkedFixture(info.outputDir);
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-open-detail="bmw-5-g60"]');
    const cv = page.locator('#car-detail [data-country-view]');
    await expect(cv).toContainText('국내 2 · 해외 1');
    await expect(cv.locator('[data-country-line="KR"]')).toContainText('국내: 승차감 — FIXTURE 출처1: 승차감이 편안하다는 요약');
    await expect(cv.locator('[data-country-line="INT"]')).toContainText('해외: 승차감');
    await expect(page.locator('#car-detail [data-detail-liked]')).toContainText('승차감 · 좋다 3 (출처 4개 중)');
    await expect(page.locator('#car-detail [data-detail-mixed]')).toContainText('핸들링 · 좋다 1 · 아쉽다 1');
    // same reviews without source_country -> no country view
    const rows = (JSON.parse(readFileSync(path.join(fx.data, 'reviews.json'), 'utf8')) as Record<string, unknown>[]).map(({ source_country: _drop, ...r }) => r);
    writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'reviews-data', JSON.stringify(rows)));
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-open-detail="bmw-5-g60"]');
    await expect(page.locator('#car-detail [data-country-view]')).toHaveCount(0);
  });
});

test.describe('r11 dream garage (D-62, D-65)', () => {
  test('save and unsave ♥/⭐, survives reload, garage lists names only (no totals), separate key', async ({ page }) => {
    await page.goto(pageUrl);
    const bm = page.locator('#cards .car[data-slug="bmw-x5"] .bookmark');
    await bm.click();
    await expect(bm).toHaveAttribute('aria-expanded', 'true');
    await page.click('#cards .car[data-slug="bmw-x5"] [data-save="want"]');
    await page.click('#cards .car[data-slug="bmw-x5"] [data-save="ride"]');
    await expect(page.locator('#garage-want [data-slug="bmw-x5"]')).toHaveText('BMW X5');
    await expect(page.locator('#garage-ride [data-slug="bmw-x5"]')).toHaveText('BMW X5');
    await page.reload();
    await expect(page.locator('#garage-want [data-slug="bmw-x5"]')).toHaveCount(1);
    await expect(page.locator('#cards .car[data-slug="bmw-x5"] .bookmark')).toHaveText('♥');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('carlens.garage.v1')))!)).toEqual({ want: { 'bmw-x5': true }, ride: { 'bmw-x5': true } });
    expect(await page.evaluate(() => localStorage.getItem('carlens.interest.v1'))).toBeNull();   // separate from "보고 싶어요"
    const garage = await page.locator('#garage').innerText();
    expect(garage).not.toMatch(/\d[\d,]*\s*원|(합계|총액)\s*[:：]?\s*\d/);   // the note says totals are not made
    await page.click('#cards .car[data-slug="bmw-x5"] .bookmark');
    await page.click('#cards .car[data-slug="bmw-x5"] [data-save="want"]');
    await expect(page.locator('#garage-want [data-garage-empty]')).toBeVisible();
    const names = await page.evaluate(() => (window as unknown as { carlensSignals: { list(): { name: string }[]; sent: boolean } }).carlensSignals);
    expect(names.sent).toBe(false);
  });

  test('keyboard: bookmark opens the menu with Enter, Escape closes it and returns focus', async ({ page }) => {
    await page.goto(pageUrl);
    const bm = page.locator('#cards .car[data-slug="taycan"] .bookmark');
    await bm.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cards .car[data-slug="taycan"] [data-save="want"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#garage-want [data-slug="taycan"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(bm).toBeFocused();
    await expect(bm).toHaveAttribute('aria-expanded', 'false');
  });

  test('localStorage blocked: saving works in memory, no page errors, nothing sent', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked'); } }); });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const external = trackExternal(page);
    await page.goto(pageUrl);
    await page.click('#cards .car[data-slug="rx-500h"] .bookmark');
    await page.click('#cards .car[data-slug="rx-500h"] [data-save="ride"]');
    await expect(page.locator('#garage-ride [data-slug="rx-500h"]')).toHaveText('렉서스 RX 500h');
    await expect(page.locator('#cards .car[data-slug="rx-500h"] .bookmark')).toHaveText('⭐');
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
  });
});

test.describe('r11 price bands', () => {
  test('bands list trims only, "no data" for an empty band, Benz keeps the VAT note, DISCOVER recorded', async ({ page }) => {
    await page.goto(pageUrl);
    const trims = readJson('data/trims_preview.json').trims as { trim_name: string; price_krw: number | null }[];
    await page.click('[data-trim-band="lt70"]');
    await expect(page.locator('#band-empty')).toHaveText('이 구간은 아직 데이터가 없어요');
    await expect(page.locator('#band-results li')).toHaveCount(trims.filter((t) => t.price_krw != null && t.price_krw < 7e7).length);
    await page.click('[data-trim-band="70to80"]');
    const expected = trims.filter((t) => t.price_krw != null && t.price_krw >= 7e7 && t.price_krw < 8e7).map((t) => t.trim_name);
    await expect(page.locator('#band-results li')).toHaveCount(expected.length);
    await expect(page.locator('#band-results [data-band-trim="520i"]')).toContainText('72,000,000원');
    await expect(page.locator('#band-results [data-band-trim="E 200 AVANTGARDE"]')).toContainText('VAT 여부 미확인');
    await expect(page.locator('#band-empty')).toBeHidden();
    await page.click('[data-trim-band="gte100"]');
    await expect(page.locator('#band-results li')).toHaveCount(trims.filter((t) => t.price_krw != null && t.price_krw >= 1e8).length);
    // every listed row is a trim from trims_preview.json (no other models suggested)
    for (const name of await page.locator('#band-results li').evaluateAll((ls) => ls.map((l) => l.getAttribute('data-band-trim')))) expect(trims.some((t) => t.trim_name === name)).toBe(true);
    await page.click('[data-trim-band="gte100"]');
    await expect(page.locator('#band-results li')).toHaveCount(0);
    const names = await page.evaluate(() => (window as unknown as { carlensSignals: { list(): { name: string }[] } }).carlensSignals.list().map((s) => s.name));
    expect(names.filter((n) => n === 'DISCOVER').length).toBe(3);
  });
});

test.describe('r11 audit additions', () => {
  test.describe.configure({ timeout: 180_000 });
  const run = (args: string[]) => {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'audit-url.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, AUDIT_OFFLINE: '1' } });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };

  test('checked photos page: overlay text contrast (light/dark), strip scroll and storage-block checks pass (FIXTURE)', ({}, info) => {
    const fx = photoPage(info.outputDir);
    const r = run([fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/구경 띠·스크롤 후 외부 요청 0 \(r11\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/준비중 카드에 숫자·평가 문구 없음 \(r11\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/저장소 차단 시 동작 \(r11\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/사진 위 글자 대비 \(라이트\/다크\)\s+PASS\s+PASS\s+PASS/);
  });

  test('a number or a ranking word on a 준비중 card fails (FIXTURE)', ({}, info) => {
    const fx = checkedFixture(info.outputDir);
    const html = readFileSync(fx.page, 'utf8').replace("else bd.appendChild(el('p', { 'class': 'mini' }, '가격·후기 준비중'));",
      "else bd.appendChild(el('p', { 'class': 'mini' }, '가격·후기 준비중 · 인기 2위 · 119,200,000원~'));");
    writeFileSync(fx.page, html);
    const r = run([fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(/\[FAIL\] 1280 준비중 카드에 숫자·평가 문구 없음 \(r11\): BMW X5: 숫자 2, 119,200,000/);
    expect(r.out).toContain('평가 문구 인기');
  });

  test('a page that breaks when localStorage is blocked fails, and a lazy external request after scrolling fails (FIXTURE)', ({}, info) => {
    const fx = checkedFixture(info.outputDir);
    const html = readFileSync(fx.page, 'utf8')
      .replace("var KEY = 'carlens.interest.v1';", "var KEY = 'carlens.interest.v1'; window.localStorage.getItem('probe');")
      .replace('</body>', '<img loading="lazy" alt="" style="margin-top:4000px" src="https://lazy.fixture.invalid/x.png"></body>');
    writeFileSync(fx.page, html);
    const r = run([fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(/\[FAIL\] 1280 저장소 차단 시 동작 \(r11\): pageerror: storage blocked/);
    expect(r.out).toMatch(/\[FAIL\] 1280 구경 띠·스크롤 후 외부 요청 0 \(r11\): lazy\.fixture\.invalid/);
  });
});
