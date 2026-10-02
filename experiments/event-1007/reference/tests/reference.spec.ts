import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkedFixture } from './helpers';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const repo = path.resolve(root, '..', '..');
const pagePath = path.join(root, 'reference', 'index.html');
const pageUrl = pathToFileURL(pagePath).href;
const screens = path.join(root, 'reference', 'screens');
const readJson = (p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8'));

async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}
async function visibleSlugs(page: Page) {
  return page.$$eval('#cards .car:not([hidden])', (cards) => cards.map((c) => (c as HTMLElement).dataset.slug).sort());
}
function trackExternal(page: Page) {
  const external: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file:')) external.push(r.url()); });
  return external;
}
// Writes a copy of the page with FIXTURE reviews/images embedded (data/ stays empty).
function fixturePage(outDir: string) {
  const fx = (f: string) => readFileSync(path.join(root, 'tests', 'fixtures', f), 'utf8').trim();
  const put = (html: string, id: string, json: string) => html.replace(
    new RegExp(String.raw`(<script type="application/json" id="${id}">\r?\n)[\s\S]*?(\r?\n</script>)`),
    (_m, a, b) => a + json + b,
  );
  const html = put(put(put(readFileSync(pagePath, 'utf8'), 'reviews-data', fx('reviews.fixture.json')),
    'images-data', fx('images.fixture.json')), 'videos-data', fx('videos.fixture.json'));
  mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, 'fixture-page.html');
  writeFileSync(out, html);
  return pathToFileURL(out).href;
}

test.describe('reference page (E-track, D-38~D-43)', () => {
  // ---------- existing 8 (kept; selectors follow the new layout)
  test('embedded data equals data/cars.json, trims_preview.json, reviews.json, images.json and dimension_labels.json', async ({ page }) => {
    await page.goto(pageUrl);
    const cars = await page.$eval('#cars-data', (e) => JSON.parse(e.textContent || ''));
    const trims = await page.$eval('#trims-data', (e) => JSON.parse(e.textContent || ''));
    const reviews = await page.$eval('#reviews-data', (e) => JSON.parse(e.textContent || ''));
    const images = await page.$eval('#images-data', (e) => JSON.parse(e.textContent || ''));
    expect(images).toEqual(readJson('data/images.json'));
    const labels = await page.$eval('#labels-data', (e) => JSON.parse(e.textContent || ''));
    expect(labels).toEqual(readJson('data/dimension_labels.json'));
    expect(cars).toEqual(readJson('data/cars.json'));
    expect(trims).toEqual(readJson('data/trims_preview.json'));
    expect(reviews).toEqual(readJson('data/reviews.json'));
    // D-55: videos-data is computed from verified_sources.json (empty list -> no videos)
    const videos = await page.$eval('#videos-data', (e) => JSON.parse(e.textContent || ''));
    if ((readJson('data/verified_sources.json') as unknown[]).length === 0) expect(videos).toEqual([]);
    expect(cars.cars).toHaveLength(10);
    expect(trims.trims.filter((t: { car_slug: string }) => t.car_slug === 'bmw-5-g60')).toHaveLength(13);
    expect(trims.trims.filter((t: { car_slug: string }) => t.car_slug === 'benz-e-w214')).toHaveLength(9);
  });

  for (const vp of [
    { name: 'desktop-1280', width: 1280, height: 800 },
    { name: 'tablet-768', width: 768, height: 1024 },
    { name: 'mobile-390', width: 390, height: 844 },
    { name: 'mobile-375', width: 375, height: 812 },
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
    expect(await visibleSlugs(page)).toHaveLength(10);
    await page.click('[data-chip="body"][data-value="SUV"]');
    expect(await visibleSlugs(page)).toEqual(['bmw-x5', 'bmw-x7', 'defender', 'range-rover-sport', 'rx-500h', 'xc90']);
    await page.click('[data-chip="band"][data-value="1억~2억"]');
    expect(await visibleSlugs(page)).toEqual(['bmw-x5', 'bmw-x7', 'defender', 'range-rover-sport', 'rx-500h']);   // r12: price_band from official prices
    await page.click('#filter-reset');
    await page.click('[data-chip="band"][data-value="1억 미만"]');
    expect(await visibleSlugs(page)).toEqual(['benz-e-w214', 'bmw-5-g60', 'xc90']);   // r12: XC90 from the Volvo page
    await expect(page.locator('#result-count')).toHaveText('3개 차종');
    await page.click('[data-chip="band"][data-value="2억 이상"]');
    expect(await visibleSlugs(page)).toEqual([]);
  });

  test('"보고 싶어요" counts at most once per car per browser and survives reload', async ({ page }) => {
    await page.goto(pageUrl);
    const btn = page.locator('[data-interest="bmw-x5"]');
    await expect(btn).toHaveText('보고 싶어요');
    await btn.click();
    await expect(btn).toHaveText('보고 싶어요 (눌렀어요)');
    await page.reload();
    await expect(page.locator('[data-interest="bmw-x5"]')).toHaveText('보고 싶어요 (눌렀어요)');
    await expect(page.locator('[data-interest="bmw-x7"]')).toHaveText('보고 싶어요');
    expect(await page.evaluate(() => localStorage.getItem('carlens.interest.v1'))).toBe('{"bmw-x5":true}');
  });

  test('page still works when localStorage throws', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked'); } });
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pageUrl);
    await expect(page.locator('#cards .car')).toHaveCount(10);
    const btn = page.locator('[data-interest="rx-500h"]');
    await btn.click();
    await expect(btn).toHaveText('보고 싶어요 (눌렀어요)');
    await expect(page.locator('#my-count')).toHaveText('1');
    expect(errors).toEqual([]);
  });

  test('no network requests, sample labels, ad label, consent on notify only, mailto for contacts (D-42)', async ({ page }, info) => {
    const external = trackExternal(page);
    await page.goto(pageUrl);
    await expect(page.locator('.badge.sample:visible')).toHaveCount(0);   // r15 (D-75): rehearsal mode shows no sample label
    // normal mode, BMW without checked rows (Benz checked): the three BMW cells carry the sample label
    await page.goto(pathToFileURL(checkedFixture(info.outputDir, { onlyCar: 'benz-e-w214' }).page).href);
    await expect(page.locator('#consensus-map .badge.sample')).toHaveCount(3);
    await expect(page.locator('[data-cell="이런 분께 맞음"]')).toHaveCount(0);
    await expect(page.locator('[data-contact="partner"] .badge.ad')).toHaveText('광고');
    await expect(page.locator('img')).toHaveCount(0);

    const form = page.locator('form[data-form="notify"]');
    await form.locator('input[type="email"]').fill('reader@synthetic.invalid');
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('.form-msg')).toHaveText('개인정보 수집·이용에 동의해야 신청할 수 있습니다.');
    await form.locator('input[name="consent"]').check();
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('.form-msg')).toHaveText('리허설 화면입니다. 서버로 전송되지 않았습니다.');

    await expect(page.locator('form[data-form]')).toHaveCount(1);
    await expect(page.locator('input[name="consent"]')).toHaveCount(1);
    for (const key of ['dealer', 'partner']) {
      const card = page.locator(`[data-contact="${key}"]`);
      await expect(card.locator('input')).toHaveCount(0);
      const href = await card.locator(`a[data-mailto="${key}"]`).getAttribute('href');
      expect(href).toMatch(/^mailto:EVENT_EMAIL_PLACEHOLDER\?subject=/);
    }
    const consent = form.locator('.consent-text');
    for (const part of ['수집 항목: 이메일', '이용 목적: 알림 발송', '수집 주체: carlens 베타 운영자(개인 명의)',
                        '연락처: [행사 전용 이메일', '보유 기간: [결정 필요]', '합의·구경 화면은 그대로 이용할 수 있습니다']) {
      await expect(consent).toContainText(part);
    }
    expect(external).toEqual([]);
  });

  test('KR trim tables show 13 BMW and 9 Benz rows with source notes', async ({ page }) => {
    await page.goto(pageUrl);
    await expect(page.locator('table[data-car="bmw-5-g60"] tbody tr')).toHaveCount(13);
    await expect(page.locator('table[data-car="benz-e-w214"] tbody tr')).toHaveCount(9);
    await expect(page.locator('.trim-source[data-car="bmw-5-g60"]')).toContainText('BMW 코리아 공식 가격표 2026년 9월');
    await expect(page.locator('.trim-source[data-car="benz-e-w214"]')).toContainText('VAT 여부 미확인');
    await expect(page.locator('table[data-car="benz-e-w214"] tr[data-trim="E 200 AVANTGARDE"] td.num')).toHaveText('77,500,000원');
    await expect(page.locator('#trims')).toContainText('기준월: 2026년 9월');
  });

  // ---------- new
  test('band is single-select; body and electrified combine; reset and empty message', async ({ page }) => {
    await page.goto(pageUrl);
    await page.click('[data-chip="band"][data-value="1억 미만"]');
    await page.click('[data-chip="band"][data-value="1억~2억"]');
    await expect(page.locator('[data-chip="band"][aria-pressed="true"]')).toHaveCount(1);
    await page.click('[data-chip="band"][data-value="1억~2억"]');
    await expect(page.locator('[data-chip="band"][aria-pressed="true"]')).toHaveCount(0);

    await page.click('[data-chip="body"][data-value="세단"]');
    await page.click('[data-chip="fuel"][data-value="electrified"]');
    expect(await visibleSlugs(page)).toEqual(['benz-e-w214', 'bmw-5-g60', 'bmw-7', 'taycan']);   // r12: 750e (phev) in the price list
    await page.click('[data-chip="body"][data-value="SUV"]');
    expect(await visibleSlugs(page)).toEqual(['bmw-x5', 'range-rover-sport', 'rx-500h', 'xc90']);   // r12: X5 50e, RRS P550e, XC90 plug-in hybrid are phev
    await page.click('[data-chip="band"][data-value="2억 이상"]');
    expect(await visibleSlugs(page)).toEqual([]);
    await expect(page.locator('#empty-msg')).toBeVisible();
    await expect(page.locator('#result-count')).toHaveText('0개 차종');

    await page.click('#filter-reset');
    expect(await visibleSlugs(page)).toHaveLength(10);
    await expect(page.locator('#empty-msg')).toBeHidden();
    await expect(page.locator('#browse [aria-pressed="true"]')).toHaveCount(0);
  });

  test('"보고 싶어요" is a toggle with aria-pressed and fills the collapsible "내 구경 목록"', async ({ page }) => {
    await page.goto(pageUrl);
    const btn = page.locator('[data-interest="bmw-x5"]');
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#my-count')).toHaveText('1');
    await expect(page.locator('#my-items li[data-mine="bmw-x5"]')).toBeHidden();
    await page.click('#my-list summary');
    await expect(page.locator('#my-items li[data-mine="bmw-x5"]')).toBeVisible();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await expect(btn).toHaveText('보고 싶어요');
    await expect(page.locator('#my-count')).toHaveText('0');
    await expect(page.locator('#my-items li[data-empty]')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('carlens.interest.v1'))).toBe('{}');
  });

  test('consensus tabs switch by click and keyboard (←/→)', async ({ page }, info) => {
    await page.goto(pathToFileURL(checkedFixture(info.outputDir).page).href);   // r15: tabs exist in normal mode only
    const g60 = page.locator('#consensus-tabs [data-slug="bmw-5-g60"]');
    const w214 = page.locator('#consensus-tabs [data-slug="benz-e-w214"]');
    await expect(g60).toHaveAttribute('aria-selected', 'true');
    await w214.click();
    await expect(w214).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#consensus-meta')).toContainText('벤츠 E클래스');
    await w214.focus();
    await page.keyboard.press('ArrowRight');
    await expect(g60).toHaveAttribute('aria-selected', 'true');
    await expect(g60).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(w214).toHaveAttribute('aria-selected', 'true');
  });

  test('reviews.json rules: human_checked only, enum dimensions, N/M counts, mixed stance (FIXTURE)', async ({ page }, info) => {
    await page.goto(fixturePage(info.outputDir));
    const map = page.locator('#consensus-map');
    await expect(map).not.toContainText('미확인');            // human_checked=false row never shown
    await expect(map).not.toContainText('COMFORT');           // not a claim_dimension value
    await expect(page.locator('#consensus-meta')).toContainText('출처 6개');   // source 9 has only a tie -> not in N (D-44)
    await expect(page.locator('#consensus-map')).not.toContainText('동률만');
    const pros = page.locator('[data-cell="공통 특장점"]');
    // RIDE: 3 sources positive (source 1 has a POS/NEG tie -> no vote, VOTE_RULE) -> common (3 >= 3)
    await expect(pros.locator('[data-dimension="RIDE"]')).toHaveAttribute('data-kind', 'common');
    await expect(pros.locator('[data-dimension="RIDE"] strong')).toHaveText('승차감');            // D-49 label
    await expect(pros.locator('[data-dimension="RIDE"] strong')).toHaveAttribute('title', 'RIDE');
    await expect(page.locator('[data-cell="엇갈리는 평가"] [data-dimension="HANDLING"] strong')).toHaveText('핸들링');
    await expect(page.locator('[data-dimension="CARGO"]')).toHaveCount(0);
    await expect(pros.locator('[data-dimension="RIDE"] [data-nm]')).toHaveAttribute('data-nm', '3/6');
    await expect(pros.locator('[data-dimension="RIDE"] .bar i')).toHaveAttribute('style', /width: 50%/);
    await expect(page.locator('#consensus-map')).not.toContainText('딱딱하다');
    // NVH / VALUE: 1 source -> "참고 의견(출처 1개)" (D-44)
    await expect(pros.locator('[data-dimension="NVH"]')).toHaveAttribute('data-kind', 'reference');
    await expect(pros.locator('[data-dimension="NVH"]')).toContainText('참고 의견(출처 1개)');
    await expect(pros.locator('[data-dimension="NVH"] [data-nm]')).toHaveAttribute('data-nm', '1/6');
    const cons = page.locator('[data-cell="공통 아쉬운 점"]');
    await expect(cons.locator('[data-dimension="VALUE"]')).toHaveAttribute('data-kind', 'reference');
    await expect(cons).toContainText('출처 3개 이상이 같은 평가를 한 항목이 아직 없습니다.');
    await expect(page.locator('[data-cell="엇갈리는 평가"] [data-dimension="HANDLING"] [data-split]')).toHaveAttribute('data-split', '1/1');
    await expect(page.locator('[data-cell="공통 특장점"] [data-dimension="HANDLING"]')).toHaveCount(0);
    await expect(page.locator('[data-cell="이런 분께 맞음"]')).toHaveCount(0);       // hidden even with data (D-44)
    await expect(page.locator('#consensus-map')).not.toContainText(/총점|순위|승자/);
    // the other car has no checked reviews -> sample placeholders
    await page.click('#consensus-tabs [data-slug="benz-e-w214"]');
    await expect(page.locator('#consensus-map .badge.sample')).toHaveCount(3);
  });

  test('YouTube embed makes no request until clicked (FIXTURE)', async ({ page }, info) => {
    const external = trackExternal(page);
    await page.route(/youtube/, (route) => route.abort());
    await page.goto(fixturePage(info.outputDir));
    const load = page.locator('[data-load-video="FIXTURE0001"]');
    await expect(load).toBeVisible();
    await expect(page.locator('#media-slot iframe')).toHaveCount(0);
    expect(external).toEqual([]);
    await load.click();
    await expect(page.locator('#media-slot iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/FIXTURE0001');
    await expect.poll(() => external.some((u) => u.includes('youtube-nocookie.com/embed/FIXTURE0001'))).toBe(true);
  });

  test('keyboard: chips, toggle and links work without a mouse', async ({ page }) => {
    await page.goto(pageUrl);
    await page.locator('[data-chip="body"][data-value="SUV"]').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('[data-chip="body"][data-value="SUV"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-interest="bmw-x7"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-interest="bmw-x7"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#filter-reset').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-chip="body"][data-value="SUV"]')).toHaveAttribute('aria-pressed', 'false');
    const outline = await page.locator('#filter-reset').evaluate((e) => getComputedStyle(e).outlineStyle);
    expect(outline).not.toBe('none');
  });

  test('anchors: hero CTAs go to 구경 and 알림 신청; nav and privacy links resolve', async ({ page }) => {
    await page.goto(pageUrl);
    await expect(page.locator('[data-cta="browse"]')).toHaveAttribute('href', '#browse');
    await expect(page.locator('[data-cta="notify"]')).toHaveAttribute('href', '#notify');
    await page.click('[data-cta="notify"]');
    await expect(page.locator('#notify')).toBeInViewport();
    for (const href of await page.$$eval('a[href^="#"]', (as) => as.map((a) => a.getAttribute('href')))) {
      expect(await page.locator(href === '#top' ? '#top' : href!).count(), `target of ${href}`).toBe(1);
    }
    await expect(page.locator('#privacy')).toContainText('[결정 필요]');
  });

  test('meta: lang, title, description, OG defaults, robots noindex', async ({ page }) => {
    await page.goto(pageUrl);
    expect(await page.getAttribute('html', 'lang')).toBe('ko');
    await expect(page).toHaveTitle(/carlens/);
    expect(await page.getAttribute('meta[name="description"]', 'content')).toBeTruthy();
    expect(await page.getAttribute('meta[property="og:title"]', 'content')).toBeTruthy();
    expect(await page.getAttribute('meta[property="og:description"]', 'content')).toBeTruthy();
    expect(await page.getAttribute('meta[property="og:type"]', 'content')).toBe('website');
    expect(await page.getAttribute('meta[name="robots"]', 'content')).toBe('noindex');
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
  });

  test('mobile 390: touch targets ≥ 44px, labelled email input', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(pageUrl);
    const small = await page.$$eval('button, a.btn, .chip, .tab, summary, nav a', (els) =>
      els.filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: (e.textContent || '').trim().slice(0, 20), h: e.getBoundingClientRect().height }))
        .filter((x) => x.h < 44));
    expect(small).toEqual([]);
    await expect(page.getByLabel('이메일')).toHaveCount(1);
  });

  test('MIN_REVIEWS_FOR_DISPLAY on the page equals docs/00_DECISIONS (D-44 uses the existing value)', async () => {
    const decisions = readFileSync(path.join(repo, 'docs', '00_DECISIONS.md'), 'utf8');
    const docValue = decisions.match(/^\| MIN_REVIEWS_FOR_DISPLAY \| (\d+) \|/m)?.[1];
    const pageValue = readFileSync(pagePath, 'utf8').match(/var MIN_REVIEWS_FOR_DISPLAY = (\d+);/)?.[1];
    expect(docValue).toBeDefined();
    expect(pageValue).toBe(docValue);
  });

  test('images.json: only human_checked rows render, with author/license/source credit (FIXTURE, D-45)', async ({ page }, info) => {
    const external = trackExternal(page);
    await page.goto(fixturePage(info.outputDir));
    const g60 = page.locator('#cards .car[data-slug="bmw-5-g60"]');
    await expect(g60.locator('img[data-image="bmw-5-g60"]')).toHaveCount(1);
    // r11: the card keeps only a "사진 출처" link; author and license move to the detail panel
    await expect(g60.locator('a.photo-src')).toHaveAttribute('href', 'https://fixture.invalid/photo-1');
    await page.click('[data-open-detail="bmw-5-g60"]');
    await expect(page.locator('#car-detail')).toContainText('사진: FIXTURE 사진가 1 · FIXTURE-LICENSE');
    await expect(page.locator('#car-detail .credit a')).toHaveAttribute('href', 'https://fixture.invalid/photo-1');
    await page.click('#car-detail button:has-text("닫기")');
    const w214 = page.locator('#cards .car[data-slug="benz-e-w214"]');
    await expect(w214.locator('img')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('FIXTURE 사진가 2');
    // D-48: human_checked rows with external URLs (https:// and //) are never rendered
    await expect(page.locator('body')).not.toContainText('FIXTURE 사진가 3');
    await expect(page.locator('body')).not.toContainText('FIXTURE 사진가 4');
    await expect(page.locator('img[src^="http"], img[src^="//"]')).toHaveCount(0);
    await expect(page.locator('#media-slot figure.pic img')).toHaveCount(1);
    await expect(page.locator('#media-slot figure.pic')).toContainText('FIXTURE-LICENSE');
    await page.click('#consensus-tabs [data-slug="benz-e-w214"]');
    await expect(page.locator('#media-slot figure.pic')).toHaveCount(0);
    expect(external).toEqual([]);
  });

  test('10 model cards with unique slugs; "보고 싶어요" toggles each model separately (D-46)', async ({ page }) => {
    await page.goto(pageUrl);
    const slugs = await page.$$eval('#cards .car', (cs) => cs.map((c) => (c as HTMLElement).dataset.slug));
    expect(slugs).toHaveLength(10);
    expect(new Set(slugs).size).toBe(10);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    await page.click('[data-interest="taycan"]');
    await page.click('[data-interest="xc90"]');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('carlens.interest.v1')))!)).toEqual({ taycan: true, xc90: true });
    await expect(page.locator('[data-interest="defender"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-interest="range-rover-sport"]')).toHaveAttribute('aria-pressed', 'false');
    await page.click('[data-interest="taycan"]');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('carlens.interest.v1')))!)).toEqual({ xc90: true });
    await expect(page.locator('#my-count')).toHaveText('1');
    await expect(page.locator('#cards .car[data-slug="taycan"]')).toContainText('포르쉐 타이칸 · 세단 · 전기');
  });

  test('dimension_labels.json keys equal the 14 claim_dimension values and match D-49', async () => {
    const src = readFileSync(path.join(repo, 'packages', 'schemas', 'src', 'enums.ts'), 'utf8');
    const block = src.split('export const CLAIM_DIMENSION = [')[1]!.split('] as const')[0]!;
    const enumValues = [...block.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
    const labels = readJson('data/dimension_labels.json') as Record<string, string>;
    expect(Object.keys(labels).sort()).toEqual([...enumValues].sort());
    expect(Object.keys(labels)).toHaveLength(14);
    for (const v of Object.values(labels)) expect(v.trim().length).toBeGreaterThan(0);
    const decisions = readFileSync(path.join(repo, 'docs', '00_DECISIONS.md'), 'utf8');
    const row = decisions.split('\n').find((l) => l.startsWith('| DIMENSION_LABELS_KO (D-49)'))!;
    for (const [code, label] of Object.entries(labels)) expect(row).toContain(`${code} ${label}`);
  });

  test('images with http(s) or protocol-relative URLs are not rendered even when human_checked (D-48)', async ({ page }, info) => {
    const external = trackExternal(page);
    await page.goto(fixturePage(info.outputDir));
    await page.click('#consensus-tabs [data-slug="benz-e-w214"]');
    await expect(page.locator('#cards .car[data-slug="benz-e-w214"] img')).toHaveCount(0);
    await expect(page.locator('#media-slot img')).toHaveCount(0);
    await expect(page.locator('#media-slot')).toContainText('차종 이미지 · 영상 영역');
    expect(external).toEqual([]);
  });

  test('page DIMENSIONS equal the claim_dimension enum in packages/schemas', async ({ page }) => {
    await page.goto(pageUrl);
    const src = readFileSync(path.join(repo, 'packages', 'schemas', 'src', 'enums.ts'), 'utf8');
    const block = src.split('export const CLAIM_DIMENSION = [')[1]!.split('] as const')[0]!;
    const enumValues = [...block.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
    const html = readFileSync(pagePath, 'utf8');
    const pageBlock = html.split('var DIMENSIONS = [')[1]!.split('];')[0]!;
    expect([...pageBlock.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1])).toEqual(enumValues);
  });
});
