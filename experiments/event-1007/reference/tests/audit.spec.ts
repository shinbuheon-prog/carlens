import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture } from './helpers';

// D-52 tooling: scripts/audit-url.mjs (black-box page audit) and scripts/build-lovable-bundle.mjs.
// FIXTURE pages live in tests/fixtures/audit/; data copies are written under test-results/ only.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const auditFixture = (f: string) => path.join(root, 'tests', 'fixtures', 'audit', f);
// Built at runtime so no address-shaped string is stored in the repo.
const fakeEmail = () => ['fixture-user', 'fixture.invalid'].join('@');

function run(script: string, args: string[]) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

function dataCopy(dir: string, edit?: (d: string) => void) {
  const d = path.join(dir, 'data');
  mkdirSync(d, { recursive: true });
  cpSync(path.join(root, 'data'), d, { recursive: true });
  if (edit) edit(d);
  return d;
}

const failLine = (width: number, check: string) => new RegExp(`\\[FAIL\\] ${width} ${check.replace(/[()]/g, '\\$&')}`);

test.describe('audit-url (D-52)', () => {
  test.describe.configure({ timeout: 180_000 });

  // r15 (D-75): with reviews.json = [] the page is in rehearsal mode; "no checked reviews" is a WARN, not a FAIL
  test('reference/index.html passes in rehearsal mode (FAIL 0, no review WARN hidden) and writes the report and screenshots', ({}, info) => {
    const out = path.join(info.outputDir, 'out');
    const r = run('audit-url.mjs', ['reference/index.html', '--out', out]);
    expect(r.code, r.out).toBe(0);
    expect(r.out.split(/\r?\n/).filter((l) => l.includes('[FAIL]'))).toHaveLength(0);
    expect(r.out).toContain('모드 rehearsal');
    for (const w of [1280, 768, 375]) expect(r.out).toContain(`[WARN] ${w} 확인된 후기 (공개 전 필수): 후기 없음, 리허설 모드`);
    expect(r.out).toMatch(/리허설 모드 표시 \(D-75\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/결과: FAIL 0 · WARN \d+/);
    expect(r.out).toMatch(/가격: BMW 5시리즈 \(13개 가격 대조\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/가격: 벤츠 E클래스 \(9개 가격 대조\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/\[WARN\] 1280 mailto 링크 \(D-42\)/);
    const report = readFileSync(path.join(out, 'audit-report.md'), 'utf8');
    expect(report).toContain('**FAIL 0 · WARN');
    for (const w of [1280, 768, 375]) expect(existsSync(path.join(out, `audit-${w}.png`))).toBe(true);
  });

  test('FIXTURE copy with checked reviews for both cars and a credited checked photo passes with FAIL 0 (r10)', ({}, info) => {
    const fx = checkedFixture(info.outputDir, { photo: true });
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/결과: FAIL 0 · WARN \d+/);
    expect(r.out).toMatch(/확인된 후기 \(공개 전 필수\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/이미지 작성자·라이선스 \(D-54\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/미확인 이미지 노출 없음 \(D-54\)\s+PASS\s+PASS\s+PASS/);
  });

  test('a photo shown while images.json says human_checked:false fails D-54 (FIXTURE)', ({}, info) => {
    const fx = checkedFixture(info.outputDir, { pageOnlyPhoto: true });
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('[FAIL] 1280 미확인 이미지 노출 없음 (D-54): human_checked 전: bmw-g60-520i-1x7a2443.webp');
  });

  test('a photo without author/license next to it fails D-54 (FIXTURE)', ({}, info) => {
    const fx = checkedFixture(info.outputDir, { photo: true });
    const html = readFileSync(fx.page, 'utf8').replace("if (im.changes) p.appendChild", "p.textContent = ''; if (im.changes) p.appendChild");
    writeFileSync(fx.page, html);
    const r = run('audit-url.mjs', [fx.page, '--data', fx.data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(/\[FAIL\] 1280 이미지 작성자·라이선스 \(D-54\)/);
  });

  test('a video player requested before any click fails D-55 (FIXTURE, network aborted)', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const page = path.join(info.outputDir, 'autoplay.fixture.html');
    writeFileSync(page, readFileSync(auditFixture('score-words.fixture.html'), 'utf8')
      .replace('<p>종합 점수 4.5 · 이번 달 1위 차종</p>', '<iframe title="FIXTURE" src="https://www.youtube-nocookie.com/embed/FIXTURE0001"></iframe>'));
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'audit-url.mjs'), page, '--out', path.join(info.outputDir, 'out')],
      { cwd: root, encoding: 'utf8', env: { ...process.env, AUDIT_OFFLINE: '1' } });
    const out = (r.stdout || '') + (r.stderr || '');
    expect(r.status, out).toBe(1);
    expect(out).toContain('[FAIL] 1280 영상 클릭 전 외부 요청 없음 (D-55): www.youtube-nocookie.com');
  });

  test('FIXTURE score-words fails the G9 forbidden-word check and nothing else in content', ({}, info) => {
    const r = run('audit-url.mjs', [auditFixture('score-words.fixture.html'), '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    for (const w of [1280, 768, 375]) expect(r.out).toMatch(failLine(w, '점수·순위·우승 표현 없음 (G9)'));
    expect(r.out).toContain('발견: 점수, 순위, 1위');
    expect(r.out).toMatch(/가격: BMW 5시리즈 \(13개 가격 대조\)\s+PASS\s+PASS\s+PASS/);
    expect(r.out).toMatch(/robots noindex \(G8\)\s+PASS\s+PASS\s+PASS/);
  });

  test('FIXTURE benz-price fails on a wrong Benz price and a missing VAT note; BMW prices in 만원 form pass', ({}, info) => {
    const r = run('audit-url.mjs', [auditFixture('benz-price.fixture.html'), '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(failLine(1280, '가격: 벤츠 E클래스 (9개 가격 대조)'));
    expect(r.out).toContain('E 200 AMG Line: 81,000,000원이어야 하는데 81,500,000원 표시');
    expect(r.out).toContain('"VAT 여부 미확인" 표기 없음(D-41)');
    expect(r.out).toMatch(/가격: BMW 5시리즈 \(13개 가격 대조\)\s+PASS\s+PASS\s+PASS/);
  });

  test('FIXTURE benz-price fails when the Benz prices in data are null (any number shown is a FAIL)', ({}, info) => {
    const data = dataCopy(info.outputDir, (d) => {
      const f = path.join(d, 'trims_preview.json');
      const t = JSON.parse(readFileSync(f, 'utf8'));
      t.trims = t.trims.map((x: { car_slug: string }) => (x.car_slug === 'benz-e-w214' ? { ...x, price_krw: null } : x));
      writeFileSync(f, JSON.stringify(t));
    });
    const r = run('audit-url.mjs', [auditFixture('benz-price.fixture.html'), '--data', data, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(failLine(1280, '가격: 벤츠 E클래스 (데이터 빈 값 → 숫자 가격 금지(D-35/D-41))'));
    expect(r.out).toContain('E 200 AVANTGARDE: 데이터는 빈 값인데 77,500,000원 표시');
  });

  test('FIXTURE noindex-extimg fails G8 with the Lovable hint and D-48 external image', ({}, info) => {
    const r = run('audit-url.mjs', [auditFixture('noindex-extimg.fixture.html'), '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(failLine(375, 'robots noindex (G8)'));
    expect(r.out).toContain('noindex 없음 — Lovable 설정에서 noindex 필요');
    expect(r.out).toMatch(failLine(1280, '외부 이미지 없음 (D-48)'));
    expect(r.out).toContain('https://fixture.invalid/car.png');
    expect(r.out).toMatch(/\[WARN\] 1280 첫 로드 외부 요청 호스트: fixture\.invalid \/ 허용 목록 밖: fixture\.invalid/);
  });

  test('an email address in the page fails G1 and is masked in the output', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const page = path.join(info.outputDir, 'email.fixture.html');
    const html = readFileSync(auditFixture('score-words.fixture.html'), 'utf8')
      .replace('<p>종합 점수 4.5 · 이번 달 1위 차종</p>', `<p>FIXTURE 문의 ${fakeEmail()}</p>`);
    writeFileSync(page, html);
    const r = run('audit-url.mjs', [page, '--out', path.join(info.outputDir, 'out')]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toMatch(failLine(1280, '이메일 주소 없음 (G1)'));
    expect(r.out).not.toContain(fakeEmail());
  });
});

test.describe('build-lovable-bundle (D-52)', () => {
  test('reviews.json = [] gives rehearsal mode (D-75) and a summary with char count and row counts', ({}, info) => {
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--out', out]);
    expect(r.code, r.out).toBe(0);
    const b = readFileSync(path.join(out, 'paste_bundle.md'), 'utf8');
    expect(b).toContain('리허설 모드: 확인된 후기 없음');
    expect(b).toContain('- 모드: rehearsal (D-75)');
    expect(b.split('---').slice(1).join('---').trimStart().startsWith('MODE = rehearsal')).toBe(true);
    expect(b).toMatch(/- 글자 수: [\d,]+자 \(붙여 넣을 부분, 분할 권장 기준\(임의\) 12,000자/);
    const trimRows = JSON.parse(readFileSync(path.join(root, 'data', 'trims_preview.json'), 'utf8')).trims.length;   // r12: grows with official trims
    expect(b).toContain(`CARS 10행 · TRIMS ${trimRows}행 · LABELS 14개 · REVIEWS 0행 (리허설 모드)`);
    expect(b).toContain('CARS =\n```json');
    expect(b).toContain('TRIMS =\n```json');
    expect(b).toContain('LABELS =\n```json');
    expect(b).toContain('한국어 단일 페이지 웹앱을 만들어 줘.');
    expect(existsSync(path.join(out, 'paste_followups.md'))).toBe(false);
  });

  test('only human_checked:true review rows go into the bundle', ({}, info) => {
    const data = dataCopy(info.outputDir, (d) => {
      writeFileSync(path.join(d, 'reviews.json'), readFileSync(path.join(root, 'tests', 'fixtures', 'reviews.fixture.json')));
    });
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--data', data, '--out', out]);
    expect(r.code, r.out).toBe(0);
    const b = readFileSync(path.join(out, 'paste_bundle.md'), 'utf8');
    expect(b).toContain('REVIEWS =\n```json');
    expect(b).toContain('FIXTURE 출처1: 승차감이 편안하다는 요약');
    expect(b).not.toContain('FIXTURE 출처4(미확인)');
    expect(b).not.toContain('"human_checked":false');
    expect(b).toContain('REVIEWS 12행(human_checked:false 1행 제외)');
    // r15: checked rows -> normal mode, no rehearsal line
    expect(b).not.toContain('리허설 모드: 확인된 후기 없음');
    expect(b).toContain('MODE = normal');
  });

  test('stops without writing when an email address would enter the bundle', ({}, info) => {
    const data = dataCopy(info.outputDir, (d) => {
      const rows = JSON.parse(readFileSync(path.join(root, 'tests', 'fixtures', 'reviews-valid.fixture.json'), 'utf8'));
      rows[0] = { ...rows[0], human_checked: true, source_author: `FIXTURE ${fakeEmail()}` };
      writeFileSync(path.join(d, 'reviews.json'), JSON.stringify(rows));
    });
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--data', data, '--out', out]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('email or key pattern found');
    expect(r.out).not.toContain(fakeEmail());
    expect(existsSync(path.join(out, 'paste_bundle.md'))).toBe(false);
  });

  test('--split puts the prompt body and CARS in the bundle and the other data in followups', ({}, info) => {
    const out = path.join(info.outputDir, 'dist');
    const r = run('build-lovable-bundle.mjs', ['--split', '--out', out]);
    expect(r.code, r.out).toBe(0);
    const b = readFileSync(path.join(out, 'paste_bundle.md'), 'utf8');
    // r12: follow-ups are packed into paste_followups.md, paste_followups_2.md, ... each under the split hint
    const names = readdirSync(out).filter((n) => /^paste_followups(_\d+)?\.md$/.test(n)).sort();
    expect(names[0]).toBe('paste_followups.md');
    for (const n of [...names, 'paste_bundle.md']) expect(Number(readFileSync(path.join(out, n), 'utf8').match(/글자 수: ([\d,]+)자/)![1].replace(/,/g, '')), n).toBeLessThanOrEqual(12000);
    const f = names.map((n) => readFileSync(path.join(out, n), 'utf8')).join('\n');
    expect(b).toContain('한국어 단일 페이지 웹앱을 만들어 줘.');
    // r13: CARS stays with the body when both fit under the hint, otherwise it is the first follow-up — never both
    const carsInBody = b.includes('CARS =\n```json');
    expect(carsInBody || f.indexOf('CARS =\n```json') < f.indexOf('TRIMS =')).toBe(true);
    expect(carsInBody && f.includes('CARS =')).toBe(false);
    expect(b).not.toContain('TRIMS =');
    expect(b).not.toContain('LABELS =');
    expect(f).toContain('TRIMS =\n```json');
    expect(f).toContain('LABELS =\n```json');
    expect(f).toContain('리허설 모드: 확인된 후기 없음');
  });
});
