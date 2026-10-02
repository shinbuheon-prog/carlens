import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkedFixture, fixtureFile, pagePath, putBlock, root } from './helpers';

// r15: rehearsal mode (D-75), photo sheet + set-photo-checked (D-76), summary label by tool (D-77),
// Lovable photo assets. Copies under test-results/ only; data/ and reference/index.html are never changed.
const NOTICE = '후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다';
const LEAKS = [/예시 · 원문 대조 전/, /샘플/, /출처 \d+개 중 \d+개/, /(좋다|아쉽다) \d/, /전문가는 이렇게 봤어요/, /국가별 시선/, /근거 경로/, /사람들이 좋아한 것|갈린 것/, /국내 \d+ · 해외 \d+/];
const images = JSON.parse(readFileSync(path.join(root, 'data', 'images.json'), 'utf8')) as { car_slug: string; image_url: string; human_checked: boolean; rejected?: boolean }[];
const fileOf = (i: number) => path.basename(images[i].image_url);
const screens = path.join(root, 'reference', 'screens');

function run(script: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, AUDIT_OFFLINE: '1', CARLENS_URL: '', ...env } });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function dataCopy(dir: string) {
  const d = path.join(dir, 'data');
  mkdirSync(d, { recursive: true });
  cpSync(path.join(root, 'data'), d, { recursive: true });
  return d;
}
// the reference page as it is (rehearsal), copied so a test can change it
function rehearsalCopy(dir: string, mutate?: (html: string) => string) {
  const data = dataCopy(dir);
  const pageDir = path.join(dir, 'page');
  mkdirSync(pageDir, { recursive: true });
  let html = readFileSync(pagePath, 'utf8');
  if (mutate) html = mutate(html);
  const page = path.join(pageDir, 'index.html');
  writeFileSync(page, html);
  return { data, page };
}
function trackExternal(page: Page) {
  const external: string[] = [];
  page.on('request', (r) => { if (!/^(file|data):/.test(r.url())) external.push(r.url()); });
  return external;
}

test.describe('r15 mode rule (D-75)', () => {
  test('detectMode: 0 checked rows -> rehearsal, 1 or more -> normal, --mode overrides, bad value throws', ({}, info) => {
    const empty = dataCopy(path.join(info.outputDir, 'a'));
    const one = dataCopy(path.join(info.outputDir, 'b'));
    const rows = JSON.parse(readFileSync(fixtureFile('reviews-both-cars.fixture.json'), 'utf8'));
    writeFileSync(path.join(one, 'reviews.json'), JSON.stringify([rows[0], { ...rows[1], human_checked: false }]));
    const code = `import { detectMode } from ${JSON.stringify(pathToFileURL(path.join(root, 'scripts', 'lib', 'mode.mjs')).href)};
      const out = [detectMode(${JSON.stringify(empty)}), detectMode(${JSON.stringify(one)}), detectMode(${JSON.stringify(one)}, 'rehearsal'), detectMode(${JSON.stringify(empty)}, 'normal')];
      let bad = ''; try { detectMode(${JSON.stringify(empty)}, 'sample'); } catch (e) { bad = e.message; }
      console.log(JSON.stringify({ out, bad }));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const { out, bad } = JSON.parse(r.stdout);
    expect(out).toEqual([
      { mode: 'rehearsal', checked: 0, forced: null },
      { mode: 'normal', checked: 1, forced: null },
      { mode: 'rehearsal', checked: 1, forced: 'rehearsal' },
      { mode: 'normal', checked: 0, forced: 'normal' },
    ]);
    expect(bad).toContain('--mode must be one of rehearsal|normal');
  });

  test('page: 0 checked -> rehearsal (one notice, nothing review-dependent); 1 checked row -> normal', async ({ page }, info) => {
    const external = trackExternal(page);
    await page.goto(pathToFileURL(pagePath).href);
    await expect(page.locator('body')).toHaveAttribute('data-mode', 'rehearsal');
    await expect(page.locator('[data-rehearsal-notice]')).toHaveText(NOTICE);
    await expect(page.locator('[data-rehearsal-notice]:visible')).toHaveCount(1);
    for (const sel of ['#consensus-tabs', '#consensus-panel', '#footer-sample', '[data-sample-flag]', '#evidence']) await expect(page.locator(sel), sel).toBeHidden();
    // shown in rehearsal: headline, strip, price ladder, method, disclosure, join, privacy
    for (const sel of ['h1', '#browse #cards', '#price-ladder', '#method', '#method [data-disclosure]', '#join', '#privacy']) await expect(page.locator(sel).first(), sel).toBeVisible();
    await expect(page.locator('#cards .car')).toHaveCount(10);
    const text = await page.locator('body').innerText();
    for (const re of LEAKS) expect(text, String(re)).not.toMatch(re);
    // detail panel of a ready car and of a coming_soon car: photos, video, official prices, next cars only
    for (const slug of ['bmw-5-g60', 'xc90']) {
      await page.click(`[data-open-detail="${slug}"]`);
      const d = page.locator('#car-detail');
      await expect(d.locator('h4'), slug).toHaveText(['사진', '영상', '한국 가격', '다음에 구경할 차']);
      const t = await d.innerText();
      for (const re of LEAKS) expect(t, `${slug} ${re}`).not.toMatch(re);
      expect(t).not.toMatch(/후기 준비중|영상 후기 준비중/);
      await d.locator('button', { hasText: '닫기' }).click();
    }
    expect(external).toEqual([]);

    // one checked FIXTURE row is enough for normal mode
    const fx = checkedFixture(info.outputDir, { onlyCar: 'benz-e-w214' });
    const rows = JSON.parse(readFileSync(path.join(fx.data, 'reviews.json'), 'utf8'));
    writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'reviews-data', JSON.stringify([rows[0]])));
    await page.goto(pathToFileURL(fx.page).href);
    await expect(page.locator('body')).toHaveAttribute('data-mode', 'normal');
    await expect(page.locator('[data-rehearsal-notice]')).toBeHidden();
    await expect(page.locator('#consensus-tabs')).toBeVisible();
    await expect(page.locator('[data-sample-flag]')).toBeVisible();   // BMW has no checked row -> the flag (and audit FAIL) returns
  });

  for (const w of [375, 768, 1280]) {
    test(`rehearsal screenshot ${w}px: no horizontal scroll, notice visible`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(pathToFileURL(pagePath).href);
      await expect(page.locator('[data-rehearsal-notice]')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      mkdirSync(screens, { recursive: true });
      await page.screenshot({ path: path.join(screens, `r15-rehearsal-${w}.png`), fullPage: true });
    });
  }
});

test.describe('r15 audit in rehearsal mode (D-75)', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the reference page passes: FAIL 0, "확인된 후기" is a WARN, the D-75 row is PASS', ({}, info) => {
    const fx = rehearsalCopy(info.outputDir);
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--mode', 'rehearsal', '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/결과: FAIL 0 · WARN \d+/);
    expect(r.out).toMatch(/확인된 후기 \(공개 전 필수\)\s+WARN\s+WARN\s+WARN/);
    expect(r.out).toMatch(/리허설 모드 표시 \(D-75\)\s+PASS\s+PASS\s+PASS/);
    expect(readFileSync(path.join(info.outputDir, 'out', 'audit-report.md'), 'utf8')).toContain('rehearsal');
  });

  // false-pass guards: each FIXTURE breaks the rehearsal page in one way and must FAIL
  const cases: [string, (h: string) => string, RegExp][] = [
    ['the consensus panel left visible (sample cells leak)', (h) => h.replace("document.getElementById('consensus-panel').hidden = true;", "renderSampleFlag(); selectConsensus('bmw-5-g60');"),
      /\[FAIL\] 1280 리허설 모드 표시 \(D-75\): .*(예시 배지|샘플 표기)/],
    ['the notice removed', (h) => h.replace("document.getElementById('rehearsal-notice').hidden = false;", ''), /\[FAIL\] 1280 리허설 모드 표시 \(D-75\): .*안내/],
    ['review numbers in the detail panel', (h) => h.replace("if (trimsOf(slug).some(function (t) { return t.price_krw != null; })) priceBlock(box, slug);",
      "box.appendChild(el('p', null, 'FIXTURE 출처 4개 중 3개')); if (trimsOf(slug).some(function (t) { return t.price_krw != null; })) priceBlock(box, slug);"), /\[FAIL\] 1280 리허설 모드 표시 \(D-75\): .*후기 수치/],
    ['the footer sample sentence left visible', (h) => h.replace("document.getElementById('footer-sample').hidden = true;", ''), /\[FAIL\] 1280 리허설 모드 표시 \(D-75\): .*샘플 표기/],
  ];
  for (const [name, mutate, expected] of cases) {
    test(`FIXTURE: ${name} -> FAIL`, ({}, info) => {
      const html = readFileSync(pagePath, 'utf8');
      expect(mutate(html), 'the mutation must change the page').not.toBe(html);
      const fx = rehearsalCopy(info.outputDir, mutate);
      const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--mode', 'rehearsal', '--out', path.join(info.outputDir, 'out')]);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toMatch(expected);
    });
  }

  test('FIXTURE: a page claiming checked reviews while the data has none is audited as rehearsal and FAILs', ({}, info) => {
    const fx = checkedFixture(info.outputDir);
    writeFileSync(path.join(fx.data, 'reviews.json'), '[]');
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('모드 rehearsal');
    expect(r.out).toMatch(/\[FAIL\] 1280 리허설 모드 표시 \(D-75\)/);
  });
});

test.describe('r15 builders follow the same mode', () => {
  test.describe.configure({ timeout: 180_000 });

  test('bundle: MODE line first, no reviews or comments in rehearsal even when --mode rehearsal is forced over checked rows', ({}, info) => {
    const data = dataCopy(info.outputDir);
    writeFileSync(path.join(data, 'reviews.json'), readFileSync(fixtureFile('reviews-both-cars.fixture.json')));
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--data', data, '--out', out, '--mode', 'rehearsal']);
    expect(r.code, r.out).toBe(0);
    const b = readFileSync(path.join(out, 'paste_bundle.md'), 'utf8');
    const paste = b.split('\n---\n').slice(1).join('\n---\n').trimStart();
    expect(paste.startsWith('MODE = rehearsal')).toBe(true);
    expect(b).toContain(NOTICE);
    expect(b).not.toContain('FIXTURE');
    expect(b).toContain('REVIEWS 0행(리허설 모드라 제외) (리허설 모드)');
    const n = run('build-lovable-bundle.mjs', ['--data', data, '--out', out]);
    expect(n.code, n.out).toBe(0);
    expect(readFileSync(path.join(out, 'paste_bundle.md'), 'utf8')).toContain('MODE = normal');
    expect(run('build-lovable-bundle.mjs', ['--data', data, '--out', out, '--mode', 'sample']).code).toBe(1);
  });

  test('split bundle in rehearsal mode: every file under the 12,000-character hint', ({}, info) => {
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--mode', 'rehearsal', '--split', '--out', out]);
    expect(r.code, r.out).toBe(0);
    const names = readdirSync(out).filter((f) => f.endsWith('.md')).sort();
    expect(names.length).toBeGreaterThanOrEqual(2);
    for (const f of names) {
      const n = Number(readFileSync(path.join(out, f), 'utf8').match(/글자 수: ([\d,]+)자/)![1].replace(/,/g, ''));
      expect(n, f).toBeLessThanOrEqual(12000);
    }
    info.annotations.push({ type: 'split', description: r.out.split(/\r?\n/).filter((l) => l.includes('자')).join(' | ') });
  });
});

test.describe('r15 photo sheet and set-photo-checked (D-76)', () => {
  test('sheet: one row per photo with credit, note, check items and choice; the command follows the choices; no network', async ({ page }, info) => {
    const out = path.join(info.outputDir, 'sheet', 'index.html');
    const r = run('make-photo-sheet.mjs', ['--out', out]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain(`make-photo-sheet: ${images.length}장`);
    const external = trackExternal(page);
    await page.goto(pathToFileURL(out).href);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    const rows = page.locator('tr[data-file]');
    await expect(rows).toHaveCount(images.length);
    const first = rows.first();
    await expect(first).toContainText(images[0].car_slug === 'bmw-5-g60' ? 'BMW' : '');
    await expect(first).toContainText(fileOf(0));
    await expect(first).toContainText('CC BY-SA 4.0');
    await expect(first).toContainText('작성자');
    await expect(first.locator('a', { hasText: '원본 페이지' })).toHaveAttribute('href', /^https:\/\/commons\.wikimedia\.org\//);
    await expect(first.locator('input[data-check]')).toHaveCount(3);
    expect(await first.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const noted = images.findIndex((x) => (x as { photo_note?: string }).photo_note);
    if (noted >= 0) await expect(rows.nth(noted).locator('.note')).toBeVisible();
    await expect(page.locator('#cmd')).toHaveValue('(사용 또는 제외를 고르면 명령이 나타납니다)');
    await first.locator('input[value="ok"]').check();
    await rows.nth(1).locator('input[value="reject"]').check();
    await rows.nth(1).locator('input[data-check="plate"]').check();
    await expect(rows.nth(1)).toHaveClass('warn');
    await expect(page.locator('#cmd')).toHaveValue(`node scripts/set-photo-checked.mjs --ok ${fileOf(0)} --reject ${fileOf(1)} --dry-run`);
    expect(external).toEqual([]);
  });

  test('set-photo-checked: dry run writes nothing; ok/reject write; unknown, overlap and empty stop; page and bundle drop rejected photos', ({}, info) => {
    const data = dataCopy(info.outputDir);
    const file = path.join(data, 'images.json');
    const before = readFileSync(file, 'utf8');
    const dry = run('set-photo-checked.mjs', ['--data', data, '--ok', `${fileOf(0)},${fileOf(1).replace(/\.webp$/, '')}`, '--reject', fileOf(2), '--dry-run']);
    expect(dry.code, dry.out).toBe(0);
    expect(dry.out).toContain('바뀌는 사진 3장 (dry run, 저장하지 않음)');
    expect(readFileSync(file, 'utf8')).toBe(before);
    for (const [args, msg] of [
      [['--ok', 'FIXTURE-none.webp'], 'not in images.json: FIXTURE-none.webp; nothing written'],
      [['--ok', fileOf(0), '--reject', fileOf(0)], `in both --ok and --reject: ${fileOf(0)}`],
      [[], 'give --ok and/or --reject file names'],
      [['--ok'], '--ok needs file names'],
    ] as [string[], string][]) {
      const bad = run('set-photo-checked.mjs', ['--data', data, ...args]);
      expect(bad.code, bad.out).toBe(1);
      expect(bad.out).toContain(msg);
      expect(readFileSync(file, 'utf8')).toBe(before);
    }
    const real = run('set-photo-checked.mjs', ['--data', data, '--ok', `${fileOf(0)},${fileOf(1)}`, '--reject', fileOf(2)]);
    expect(real.code, real.out).toBe(0);
    expect(real.out).toContain('embed-data 생략');
    const after = JSON.parse(readFileSync(file, 'utf8'));
    expect(after[0].human_checked).toBe(true);
    expect(after[1].human_checked).toBe(true);
    expect(after[2]).toMatchObject({ human_checked: false, rejected: true });
    expect(after.filter((x: { human_checked: boolean }) => x.human_checked).length).toBe(2);
    // re-approving a rejected photo clears the flag
    const back = run('set-photo-checked.mjs', ['--data', data, '--ok', fileOf(2), '--dry-run']);
    expect(back.out).toContain(`사용  ${fileOf(2)}`);

    // bundle: only the 2 approved photos; the rejected one is not there
    const out = path.join(info.outputDir, 'dist');
    const b = run('build-lovable-bundle.mjs', ['--data', data, '--out', out]);
    expect(b.code, b.out).toBe(0);
    const text = readFileSync(path.join(out, 'paste_bundle.md'), 'utf8');
    expect(text).toContain('IMAGES 2장');
    expect(text).toContain(fileOf(0));
    expect(text).not.toContain(fileOf(2));
  });

  test('page: a rejected photo is never shown, even if a row says human_checked:true', async ({ page }, info) => {
    const fx = checkedFixture(info.outputDir);
    const rows = images.map((r, i) => ({ ...r, human_checked: i < 2, rejected: i === 1 ? true : undefined }));
    writeFileSync(fx.page, putBlock(readFileSync(fx.page, 'utf8'), 'images-data', JSON.stringify(rows)));
    await page.goto(pathToFileURL(fx.page).href);
    const srcs = await page.locator('#cards img').evaluateAll((els) => els.map((e) => e.getAttribute('src') || ''));
    expect(srcs.some((s) => s.endsWith(fileOf(0)))).toBe(true);
    expect(srcs.some((s) => s.endsWith(fileOf(1)))).toBe(false);
  });

  test('Lovable assets: only approved photos are copied with credits; size and count are printed; over the limit only options are reported', ({}, info) => {
    const data = dataCopy(info.outputDir);
    const out = path.join(info.outputDir, 'assets');
    const none = run('build-lovable-assets.mjs', ['--data', data, '--out', out]);
    expect(none.code, none.out).toBe(0);
    expect(none.out).toContain('build-lovable-assets: 0장');
    expect(none.out).toContain('LIMIT: 해당 없음');
    run('set-photo-checked.mjs', ['--data', data, '--ok', `${fileOf(0)},${fileOf(1)}`, '--reject', fileOf(2)]);
    const two = run('build-lovable-assets.mjs', ['--data', data, '--out', out]);
    expect(two.code, two.out).toBe(0);
    const copied = readdirSync(out).filter((f) => f.endsWith('.webp')).sort();
    expect(copied).toEqual([fileOf(0), fileOf(1)].sort());
    const bytes = copied.reduce((s, f) => s + statSync(path.join(out, f)).size, 0);
    expect(two.out).toContain(`build-lovable-assets: 2장 · ${(bytes / 1024 / 1024).toFixed(2)} MB`);
    expect(two.out).toContain('LIMIT: OK');
    const credits = JSON.parse(readFileSync(path.join(out, 'credits.json'), 'utf8'));
    expect(credits.map((c: { file: string }) => c.file).sort()).toEqual(copied);
    for (const c of credits) expect(c.license && c.author && c.source_page_url).toBeTruthy();
    // all 30 approved -> over 10 files per message: the two options only, nothing is resized or dropped
    run('set-photo-checked.mjs', ['--data', data, '--ok', images.map((_, i) => fileOf(i)).join(',')]);
    const all = run('build-lovable-assets.mjs', ['--data', data, '--out', out]);
    expect(all.code, all.out).toBe(0);
    expect(all.out).toContain(`build-lovable-assets: ${images.length}장`);
    expect(all.out).toContain('LIMIT: 초과 — 한 메시지 첨부 10장 초과');
    expect(all.out).toContain('1) 차종당 사진 수 줄이기');
    expect(all.out).toContain('2) 해상도 줄이기');
    expect(readdirSync(out).filter((f) => f.endsWith('.webp'))).toHaveLength(images.length);
    info.annotations.push({ type: 'all-photos', description: all.out.split(/\r?\n/)[0] });
    expect(existsSync(path.join(root, 'dist', 'lovable-assets', 'FIXTURE'))).toBe(false);
  });
});

test.describe('r15 summary label by tool (D-77)', () => {
  test.describe.configure({ timeout: 180_000 });
  type Row = { car_slug: string; source_author: string; source_url: string; summary_tool?: string | null };
  const expert = JSON.parse(readFileSync(fixtureFile('expert-comments.fixture.json'), 'utf8')) as Row[];
  const bothCars = JSON.parse(readFileSync(fixtureFile('reviews-both-cars.fixture.json'), 'utf8'));
  // first source has a tool; the rest are plain URLs
  function fixture(dir: string, pageTool: (r: Row, i: number) => string | null) {
    const fx = checkedFixture(dir);
    const rows = [...bothCars, ...expert];
    writeFileSync(path.join(fx.data, 'reviews.json'), JSON.stringify(rows));
    writeFileSync(path.join(fx.data, 'verified_sources.json'), JSON.stringify(expert.map((r, i) => (i === 0 ? { url: r.source_url, summary_tool: 'LilysAI' } : r.source_url))));
    const comments = expert.map((r, i) => ({ ...r, summary_tool: pageTool(r, i), summary_note_url: null }));
    writeFileSync(fx.page, putBlock(putBlock(readFileSync(fx.page, 'utf8'), 'reviews-data', JSON.stringify(rows)), 'comments-data', JSON.stringify(comments)));
    return fx;
  }

  test('tool -> "AI 요약 · 사람이 확인 · tool", no tool -> "직접 정리"; audit PASS', async ({ page }, info) => {
    const fx = fixture(info.outputDir, (_r, i) => (i === 0 ? 'LilysAI' : null));
    await page.goto(pathToFileURL(fx.page).href);
    await page.click(`[data-open-detail="${expert[0].car_slug}"]`);
    await expect(page.locator(`#car-detail [data-expert-card][data-channel="${expert[0].source_author}"] [data-ai-label]`).first()).toHaveText('AI 요약 · 사람이 확인 · LilysAI');
    const plainRow = expert.find((r, i) => i > 0 && r.car_slug === expert[0].car_slug && r.source_author !== expert[0].source_author)!;
    await expect(page.locator(`#car-detail [data-expert-card][data-channel="${plainRow.source_author}"] [data-ai-label]`).first()).toHaveText('직접 정리');
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/전문가 카드 요약 표기 \(D-73, D-77\)\s+PASS\s+PASS\s+PASS/);
  });

  test('FIXTURE: the AI label on a card whose source has no tool -> FAIL; 직접 정리 on a card with a tool -> FAIL', ({}, info) => {
    const wrongAi = fixture(path.join(info.outputDir, 'a'), () => 'LilysAI');
    const a = run('audit-url.mjs', [wrongAi.page, '--data', wrongAi.data, '--out', path.join(info.outputDir, 'out-a')]);
    expect(a.code, a.out).toBe(1);
    expect(a.out).toMatch(/\[FAIL\] 1280 전문가 카드 요약 표기 \(D-73, D-77\): .*도구가 없는데 "직접 정리" 표기 없음/);
    const wrongDirect = fixture(path.join(info.outputDir, 'b'), () => null);
    const b = run('audit-url.mjs', [wrongDirect.page, '--data', wrongDirect.data, '--out', path.join(info.outputDir, 'out-b')]);
    expect(b.code, b.out).toBe(1);
    expect(b.out).toMatch(/\[FAIL\] 1280 전문가 카드 요약 표기 \(D-73, D-77\): .*도구\(LilysAI\)가 있는데 AI 요약 표기 없음/);
  });

  test('draft: the WhichCar 520i interior line is reworded and nothing else changed in that row', () => {
    const draft = JSON.parse(readFileSync(path.join(root, 'data', 'reviews.draft.json'), 'utf8')) as { car_slug: string; dimension: string; stance: string; source_url: string; claim_summary_ko: string }[];
    const row = draft.filter((r) => r.car_slug === 'bmw-5-g60' && r.dimension === 'INTERIOR_QUALITY' && r.stance === 'positive' && /whichcar/i.test(r.source_url));
    expect(row).toHaveLength(1);
    expect(row[0].claim_summary_ko).toContain('소재와 구성의 완성도를 높게 평가');
    expect(draft.some((r) => r.claim_summary_ko.includes('동급 최고 수준'))).toBe(false);
  });
});
