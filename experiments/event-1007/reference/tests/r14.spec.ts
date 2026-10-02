import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkedFixture, fixtureFile, pagePath, putBlock, root } from './helpers';

// r14 (D-70~D-72): expert comment cards from checked YouTube rows. FIXTURE rows only; data/ is never changed.
type Row = { car_slug: string; source_author: string; source_url: string; timestamp_sec?: number; dimension: string; stance: string; claim_summary_ko: string; human_checked: boolean };
const expert = JSON.parse(readFileSync(fixtureFile('expert-comments.fixture.json'), 'utf8')) as Row[];
const bothCars = JSON.parse(readFileSync(fixtureFile('reviews-both-cars.fixture.json'), 'utf8')) as Row[];
const draft = JSON.parse(readFileSync(path.join(root, 'data', 'reviews.draft.json'), 'utf8')) as Row[];
const screens = path.join(root, 'reference', 'screens');
const QUOTES = /["“”「」『』<>‹›«»〈〉《》]/;

function run(script: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, AUDIT_OFFLINE: '1', CARLENS_URL: '', ...env } });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
// page + data copy: checked reviews for both cars plus the 4 checked YouTube rows, listed in verified_sources.json
// r12-B: the first two sources say how the summary was made (D-73); the other two are plain URLs
const verifiedEntries = expert.map((r, i) => (i < 2 ? { url: r.source_url, summary_tool: 'LilysAI', summary_note_url: `https://fixture.invalid/lilys-note-${i + 1}` } : r.source_url));
const withTool = (rows: Row[]) => rows.map((r) => {
  const v = verifiedEntries.find((e) => typeof e === 'object' && e.url === r.source_url) as { summary_tool: string; summary_note_url: string } | undefined;
  return { ...r, summary_tool: v ? v.summary_tool : null, summary_note_url: v ? v.summary_note_url : null };
});
function expertFixture(dir: string, mutate?: (html: string) => string, pageComments: Row[] = expert) {
  const fx = checkedFixture(dir);
  const rows = [...bothCars, ...expert];
  writeFileSync(path.join(fx.data, 'reviews.json'), JSON.stringify(rows, null, 2));
  writeFileSync(path.join(fx.data, 'verified_sources.json'), JSON.stringify(verifiedEntries));
  let html = putBlock(putBlock(readFileSync(fx.page, 'utf8'), 'reviews-data', JSON.stringify(rows)), 'comments-data', JSON.stringify(withTool(pageComments)));
  if (mutate) html = mutate(html);
  writeFileSync(fx.page, html);
  return fx;
}
function trackExternal(page: Page) {
  const external: string[] = [];
  page.on('request', (r) => { if (!/^(file|data):/.test(r.url())) external.push(r.url()); });
  return external;
}

test.describe('r14 validator (D-70)', () => {
  test('quotation marks in claim_summary_ko fail; over 80 characters warns; the FIXTURE youtube rows pass', ({}, info) => {
    const bad = run('validate-reviews.mjs', [fixtureFile('reviews-bad-quote.fixture.json')]);
    expect(bad.code, bad.out).toBe(1);
    expect(bad.out).toContain('claim_summary_ko contains a quotation mark; paraphrase instead of quoting (D-70)');
    const ok = run('validate-reviews.mjs', [fixtureFile('expert-comments.fixture.json')]);
    expect(ok.code, ok.out).toBe(0);
    mkdirSync(info.outputDir, { recursive: true });
    const f = path.join(info.outputDir, 'long.json');
    writeFileSync(f, JSON.stringify([{ ...expert[0], claim_summary_ko: 'FIXTURE ' + '가'.repeat(85) }]));
    const long = run('validate-reviews.mjs', [f]);
    expect(long.code, long.out).toBe(0);
    expect(long.out).toMatch(/claim_summary_ko is 93 chars \(over 80, D-70\)/);
  });
});

test.describe('r14 expert cards on the page', () => {
  test('no checked YouTube rows: the section is hidden and only 영상 후기 준비중 shows (D-72)', async ({ page }, info) => {
    await page.goto(pathToFileURL(checkedFixture(info.outputDir).page).href);   // r15: normal mode; rehearsal hides both
    await page.click('[data-open-detail="bmw-5-g60"]');
    await expect(page.locator('#car-detail h4', { hasText: '전문가는 이렇게 봤어요' })).toHaveCount(0);
    await expect(page.locator('#car-detail [data-expert-pending="bmw-5-g60"]')).toHaveText('영상 후기 준비중');
  });

  for (const w of [1280, 768, 375]) {
    test(`cards: channel, country, paraphrase line, vote label, timestamped link; disagreement side by side; fixed order (${w}px)`, async ({ page }, info) => {
      const fx = expertFixture(info.outputDir);
      const external = trackExternal(page);
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(pathToFileURL(fx.page).href);
      await page.click('[data-open-detail="bmw-5-g60"]');
      const sec = page.locator('#car-detail [data-expert-section="bmw-5-g60"]');
      await expect(page.locator('#car-detail h4', { hasText: '전문가는 이렇게 봤어요' })).toHaveCount(1);
      const mixed = sec.locator('[data-expert-mixed="RIDE"]');
      await expect(mixed.locator('h5')).toHaveText('승차감 · 엇갈린 시선');
      const pos = mixed.locator('[data-side="positive"] [data-expert-card]');
      const neg = mixed.locator('[data-side="negative"] [data-expert-card]');
      await expect(pos).toHaveAttribute('data-channel', 'FIXTURE 채널 가');
      await expect(neg).toHaveAttribute('data-channel', 'FIXTURE Channel B');
      await expect(pos.locator('.ex-line')).toHaveText('FIXTURE 채널 가는 승차감을 좋게 봤어요');
      await expect(neg.locator('.ex-line')).toHaveText('FIXTURE Channel B는 승차감을 아쉽게 봤어요');
      await expect(pos.locator('.ex-vote')).toHaveText('좋다 1표');
      await expect(neg.locator('.ex-vote')).toHaveText('아쉽다 1표');
      await expect(pos.locator('[data-country]')).toHaveText('국내');
      const link = pos.locator('a.ex-link');
      await expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=FIXTUREA01&t=95s');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(link).toContainText('(1:35부터)');
      expect(await sec.innerText()).not.toMatch(QUOTES);
      expect(await sec.innerText()).not.toMatch(/맞다|틀리다|더 정확|옳다/);
      await page.click('#car-detail button:has-text("닫기")');
      await page.click('[data-open-detail="benz-e-w214"]');
      const channels = await page.locator('#car-detail [data-expert-section] .ex-list > [data-expert-card]').evaluateAll((cs) => cs.map((c) => c.getAttribute('data-channel')!));
      expect(channels).toEqual([...channels].sort((a, b) => a.localeCompare(b, 'ko')));
      expect(channels).toHaveLength(2);
      await page.locator('#car-detail').screenshot({ path: path.join(screens, `r14-expert-${w}.png`) });
      expect(external).toEqual([]);
    });
  }

  test('summary label on every card: AI label with tool and note link when the verified entry gives a tool, 직접 정리 otherwise (D-73, D-77)', async ({ page }, info) => {
    const fx = expertFixture(info.outputDir);
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-open-detail="bmw-5-g60"]');
    const withNote = page.locator('#car-detail [data-expert-card][data-channel="FIXTURE 채널 가"] [data-ai-label]');
    await expect(withNote).toHaveText('AI 요약 · 사람이 확인 · LilysAI · 요약 노트');
    const note = withNote.locator('a[data-summary-note]');
    await expect(note).toHaveAttribute('href', 'https://fixture.invalid/lilys-note-1');
    await expect(note).toHaveAttribute('target', '_blank');
    await expect(note).toHaveAttribute('rel', 'noopener noreferrer');
    await page.click('#car-detail button:has-text("닫기")');
    await page.click('[data-open-detail="benz-e-w214"]');
    const plain = page.locator('#car-detail [data-expert-card][data-channel="FIXTURE Channel D"] [data-ai-label]');
    await expect(plain).toHaveText('직접 정리');   // r15 (D-77): no summary_tool -> 직접 정리
    await expect(plain.locator('a')).toHaveCount(0);
  });

  test('the affiliation disclosure from data/disclosure.json is shown in 이렇게 만듭니다 (D-74)', async ({ page }) => {
    const d = JSON.parse(readFileSync(path.join(root, 'data', 'disclosure.json'), 'utf8')) as { text: string; promo_words: string[] };
    await page.goto(pathToFileURL(pagePath).href);
    await expect(page.locator('#method [data-disclosure]')).toHaveText(d.text);
    for (const w of d.promo_words) expect(d.text, w).not.toContain(w);
  });

  test('evidence panel joins the expert cards of the same car and item', async ({ page }, info) => {
    const fx = expertFixture(info.outputDir);
    await page.goto(pathToFileURL(fx.page).href);
    await page.click('[data-cell="엇갈리는 평가"] [data-dimension="RIDE"] [data-evidence="RIDE"]');
    const ev = page.locator('#evidence');
    await expect(ev.locator('h4')).toHaveText('이 항목에 대한 전문가 코멘트');
    await expect(ev.locator('[data-expert-card]')).toHaveCount(2);
    await expect(ev.locator('[data-expert-card][data-dimension="NVH"]')).toHaveCount(0);
  });
});

test.describe('r14 audit (D-70~D-72)', () => {
  test.describe.configure({ timeout: 180_000 });

  test('FIXTURE with 4 checked YouTube rows passes with FAIL 0', ({}, info) => {
    const fx = expertFixture(info.outputDir);
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/전문가 카드 요약 표기 \(D-73, D-77\)\s+PASS\s+PASS\s+PASS/);
    // the disclosure is shown but not yet confirmed by the user -> WARN, not FAIL
    expect(r.out).toMatch(/관계 공개 문구 \(D-74\)\s+WARN\s+WARN\s+WARN/);
    const d = JSON.parse(readFileSync(path.join(fx.data, 'disclosure.json'), 'utf8'));
    writeFileSync(path.join(fx.data, 'disclosure.json'), JSON.stringify({ ...d, confirmed_by_user: true }));
    const r2 = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out2')]);
    expect(r2.out).toMatch(/관계 공개 문구 \(D-74\)\s+PASS\s+PASS\s+PASS/);
    for (const row of ['전문가 코멘트 출처 링크 \\(D-70\\)', '전문가 코멘트 따옴표 인용 없음 \\(D-70\\)', '미확인 후기 행 노출 없음 \\(D-50\\)', '전문가 카드 순서 고정 \\(D-71\\)', '확인된 영상 후기 없을 때 섹션 숨김 \\(D-72\\)']) {
      expect(r.out).toMatch(new RegExp(`${row}\\s+PASS\\s+PASS\\s+PASS`));
    }
  });

  const cases: [string, (html: string) => string, Row[] | undefined, RegExp][] = [
    ['a direct quote', (h) => h, expert.map((r, i) => (i === 0 ? { ...r, claim_summary_ko: 'FIXTURE 승차감이 “구름 같다”고 함' } : r)), /\[FAIL\] 1280 전문가 코멘트 따옴표 인용 없음 \(D-70\)/],
    ['a card without its video link', (h) => h.replace("var a = el('a', { 'class': 'ex-link', href: videoAt(first.source_url, first.timestamp_sec), target: '_blank', rel: 'noopener noreferrer', 'data-expert-link': first.source_url },",
      "var a = el('span', { 'class': 'ex-link' },"), undefined, /\[FAIL\] 1280 전문가 코멘트 출처 링크 \(D-70\): .*영상 링크 없음/],
    ['an unchecked draft summary shown', (h) => h, [...expert, { ...draft[0], car_slug: 'bmw-5-g60', source_type: 'youtube', source_author: 'FIXTURE 채널 마', source_url: 'https://www.youtube.com/watch?v=FIXTUREE05', human_checked: true } as Row],
      /\[FAIL\] 1280 미확인 후기 행 노출 없음 \(D-50\)/],
    ['a reversed card order', (h) => h.replace("return a.author.localeCompare(b.author, 'ko')", "return b.author.localeCompare(a.author, 'ko')"), undefined, /\[FAIL\] 1280 전문가 카드 순서 고정 \(D-71\)/],
    ['cards without the AI summary label', (h) => h.replace('    card.appendChild(lab);', ''), undefined, /\[FAIL\] 1280 전문가 카드 요약 표기 \(D-73, D-77\)/],
    ['the disclosure line removed', (h) => h.replace("document.getElementById('disclosure').textContent = disclosure.text || '';", ''), undefined, /\[FAIL\] 1280 관계 공개 문구 \(D-74\): 문구 없음/],
    ['a promotional claim next to the disclosure', (h) => h.replace("document.getElementById('disclosure').textContent = disclosure.text || '';",
      "document.getElementById('disclosure').textContent = (disclosure.text || '') + ' 최초이자 유일한 요약 도구입니다.';"), undefined, /\[FAIL\] 1280 관계 공개 문구 \(D-74\): 문구 주변 광고성 표현: 최초, 유일/],
  ];
  for (const [name, mutate, comments, expected] of cases) {
    test(`FIXTURE with ${name} fails`, ({}, info) => {
      const fx = expertFixture(info.outputDir, mutate, comments);
      const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toMatch(expected);
    });
  }
});

test.describe('r14 card news (6th card)', () => {
  test.describe.configure({ timeout: 180_000 });

  test('with 2+ checked YouTube rows the expert card is added (6 cards); with 1 it is not', ({}, info) => {
    const fx = expertFixture(path.join(info.outputDir, 'fx'));
    const out = path.join(info.outputDir, 'cards');
    const r = run('build-cardnews.mjs', ['--out', out, '--data', fx.data]);
    expect(r.code, r.out).toBe(0);
    const pngs = readdirSync(out).filter((f) => f.endsWith('.png')).sort();
    expect(pngs).toHaveLength(6);
    expect(pngs).toContain('cardnews-6-expert.png');
    const html = readFileSync(path.join(out, 'cardnews.html'), 'utf8');
    expect(html).toContain('data-card="expert" data-verified="true"');
    expect(html).toContain('youtube.com');
    expect(html.match(/\/6<\/span>/g)).toHaveLength(6);
    for (const row of expert) expect(html.includes(row.claim_summary_ko)).toBe(false);   // generated wording only
    const expertText = (html.match(/<section class="card" data-card="expert"[\s\S]*?<\/section>/) || [''])[0].replace(/<[^>]+>/g, ' ');
    expect(expertText).toContain('전문가는 이렇게 봤어요');
    expect(expertText).not.toMatch(QUOTES);
    // only one listed source -> one checked YouTube row -> no expert card
    writeFileSync(path.join(fx.data, 'verified_sources.json'), JSON.stringify([expert[0].source_url]));
    const out1 = path.join(info.outputDir, 'cards1');
    const r1 = run('build-cardnews.mjs', ['--out', out1, '--data', fx.data]);
    expect(r1.code, r1.out).toBe(0);
    expect(readdirSync(out1).filter((f) => f.endsWith('.png'))).toHaveLength(5);
  });
});

test.describe('r12-B verified_sources entries (D-73)', () => {
  test('set-checked accepts {url, summary_tool, summary_note_url} entries and rejects a non-https note URL', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const list = path.join(info.outputDir, 'verified.json');
    const out = path.join(info.outputDir, 'reviews.json');
    writeFileSync(list, JSON.stringify([{ url: 'https://fixture.invalid/valid-2', summary_tool: 'LilysAI', summary_note_url: 'https://fixture.invalid/note' }, 1]));
    const ok = run('set-checked.mjs', [fixtureFile('reviews-valid.fixture.json'), '--sources-file', list, '--out', out]);
    expect(ok.code, ok.out).toBe(0);
    const rows = JSON.parse(readFileSync(out, 'utf8')) as Row[];
    expect(rows.map((r) => r.source_url)).toEqual(['https://fixture.invalid/valid-1', 'https://fixture.invalid/valid-1', 'https://fixture.invalid/valid-2']);
    writeFileSync(list, JSON.stringify([{ url: 'https://fixture.invalid/valid-2', summary_note_url: 'http://fixture.invalid/note' }]));
    const bad = run('set-checked.mjs', [fixtureFile('reviews-valid.fixture.json'), '--sources-file', list, '--out', path.join(info.outputDir, 'never.json')]);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('summary_note_url must be an https URL');
  });
});
