import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture } from './helpers';

// D-53 tooling: build-backup.mjs, optional_backend.sql checks, event_day_kit.md wording (SYNTHETIC values only).
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
// Built at runtime so no address-shaped string is stored in the repo.
const syntheticEmail = () => ['backup-test', 'synthetic.invalid'].join('@');

function run(script: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, EVENT_EMAIL: '', BETA_END: '', ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

test.describe('build-backup (D-53)', () => {
  test.describe.configure({ timeout: 180_000 });

  // r10: sample mode is not publishable, so the success paths use a FIXTURE copy with checked reviews.
  test('EVENT_EMAIL and BETA_END are written into the file, and the address never appears in the log', ({}, info) => {
    const fx = checkedFixture(path.join(info.outputDir, 'fx'), { photo: true });
    const out = path.join(info.outputDir, 'carlens-single.html');
    const email = syntheticEmail();
    const r = run('build-backup.mjs', ['--out', out, '--page', fx.page, '--data', fx.data], { EVENT_EMAIL: email, BETA_END: 'SYNTHETIC 베타 종료 시' });
    expect(r.code, r.out.split(email).join('<leaked>')).toBe(0);
    expect(r.out.includes(email)).toBe(false);
    expect(r.out).toMatch(/✓ EVENT_EMAIL_PLACEHOLDER 2곳 -> ba…id \(\d+ chars\)/);
    expect(r.out).toContain('build-backup: audit FAIL 0, first-load external requests 0');
    const html = readFileSync(out, 'utf8');
    expect(html).toContain(`mailto:${email}?subject=`);
    expect(html).not.toContain('EVENT_EMAIL_PLACEHOLDER');
    expect(html).not.toContain('[결정 필요]');
    expect(html).toContain('SYNTHETIC 베타 종료 시');
    const report = readFileSync(path.join(info.outputDir, 'audit', 'audit-report.md'), 'utf8');
    expect(report.includes(email)).toBe(false);
    // the checked photo is inside the file (single HTML), unchecked rows keep their path and are not rendered
    expect(r.out).toContain('✓ 확인된 사진 1장을 파일 안에 포함');
    expect(html).toContain('"image_url": "data:image/webp;base64,');
    expect(html).toContain('"image_url": "assets/bmw-g60-520i-1x7a2446.webp"');
  });

  // r15 (D-75): no checked reviews -> rehearsal mode; the backup passes because nothing review-dependent is shown
  test('rehearsal mode (no checked reviews) builds a publishable file with the notice and no review content', ({}, info) => {
    const out = path.join(info.outputDir, 'carlens-single.html');
    const r = run('build-backup.mjs', ['--out', out]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('build-backup: 모드 rehearsal');
    expect(r.out).toContain('build-backup: audit FAIL 0, first-load external requests 0');
    expect(existsSync(path.join(info.outputDir, 'carlens-single.audit-failed.html'))).toBe(false);
    expect(readFileSync(out, 'utf8')).toContain('후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다');
  });

  test('a page that shows review content while the data says rehearsal is renamed so it cannot be uploaded by mistake (FIXTURE)', ({}, info) => {
    const fx = checkedFixture(path.join(info.outputDir, 'fx'));
    // the page still carries checked FIXTURE reviews in its own block, the data folder has none -> rehearsal audit sees a leak
    writeFileSync(path.join(fx.data, 'reviews.json'), '[]');
    const out = path.join(info.outputDir, 'carlens-single.html');
    const r = run('build-backup.mjs', ['--out', out, '--page', fx.page, '--data', fx.data]);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('리허설 모드 표시 (D-75)');
    expect(r.out).toContain('renamed to carlens-single.audit-failed.html, do not publish');
    expect(existsSync(out)).toBe(false);
    expect(existsSync(path.join(info.outputDir, 'carlens-single.audit-failed.html'))).toBe(true);
  });

  test('without the environment variables it only warns and still succeeds', ({}, info) => {
    const fx = checkedFixture(path.join(info.outputDir, 'fx'));
    const out = path.join(info.outputDir, 'carlens-single.html');
    const r = run('build-backup.mjs', ['--out', out, '--page', fx.page, '--data', fx.data]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('! 자리표시자 남음: EVENT_EMAIL_PLACEHOLDER');
    expect(r.out).toContain('! 자리표시자 남음: [결정 필요]');
    const html = readFileSync(out, 'utf8');
    expect(html).toContain('mailto:EVENT_EMAIL_PLACEHOLDER');
    expect(html).toContain('[결정 필요]');
  });

  test('a malformed EVENT_EMAIL stops the build without echoing the value', ({}, info) => {
    const out = path.join(info.outputDir, 'never.html');
    const bad = 'not-an-address "<x>"';
    const r = run('build-backup.mjs', ['--out', out], { EVENT_EMAIL: bad });
    expect(r.code).toBe(1);
    expect(r.out).toContain('EVENT_EMAIL is not a plain email address (value not shown)');
    expect(r.out.includes(bad)).toBe(false);
    expect(existsSync(out)).toBe(false);
  });

  test('dist/ is ignored by git and has no tracked files', () => {
    const ignored = spawnSync('git', ['check-ignore', '-q', 'dist/carlens-single.html'], { cwd: root });
    expect(ignored.status).toBe(0);
    const tracked = spawnSync('git', ['ls-files', 'dist'], { cwd: root, encoding: 'utf8' });
    expect(tracked.stdout.trim()).toBe('');
  });
});

test.describe('optional_backend.sql (D-53)', () => {
  test('static checks pass on the shipped SQL', () => {
    const r = run('check-optional-backend.mjs', []);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('static: PASS · exec: NOT RUN (no --exec)');
  });

  test('server counter slugs equal the coming_soon slugs in cars.json, and only those cards have "보고 싶어요" (D-39, D-46)', async ({ page }) => {
    const cars = JSON.parse(readFileSync(path.join(root, 'data', 'cars.json'), 'utf8')).cars as { slug: string; status: string }[];
    const comingSoon = cars.filter((c) => c.status === 'coming_soon').map((c) => c.slug);
    const sql = readFileSync(path.join(root, 'lovable', 'optional_backend.sql'), 'utf8');
    const seed = sql.match(/insert into public\.interest_counts \(car_slug\) values([\s\S]*?);/i);
    expect(seed, 'interest_counts seed insert').not.toBeNull();
    const seeded = [...seed![1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
    expect([...seeded].sort()).toEqual([...comingSoon].sort());
    expect(seeded).not.toContain('bmw-5-g60');
    expect(seeded).not.toContain('benz-e-w214');
    await page.goto(pathToFileURL(path.join(root, 'reference', 'index.html')).href);
    const buttons = await page.$$eval('[data-interest]', (bs) => bs.map((b) => (b as HTMLElement).dataset.interest));
    expect([...buttons].sort()).toEqual([...comingSoon].sort());
  });

  test('static checks fail on a copy that grants SELECT on notify_signups or mentions service_role', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const src = readFileSync(path.join(root, 'lovable', 'optional_backend.sql'), 'utf8');
    const cases: [string, string][] = [
      [`${src}\ngrant select on public.notify_signups to anon;\n`, 'NOT OK - static: no grant select/all on notify_signups'],
      [`${src}\ncreate policy leak on public.notify_signups for select to anon using (true);\n`, 'NOT OK - static: no select/update/delete/all policy on notify_signups'],
      [`${src}\n-- uses service_role\n`, 'NOT OK - static: no service_role'],
    ];
    cases.forEach(([sql, message], i) => {
      const f = path.join(info.outputDir, `bad-${i}.sql`);
      writeFileSync(f, sql);
      const r = run('check-optional-backend.mjs', ['--sql', f]);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toContain(message);
    });
  });
});

test.describe('prompt pack wording (D-40, D-51, D-53)', () => {
  test('event_day_kit drafts use no ranking words or addresses and require the 예시 데이터 label', () => {
    const kit = readFileSync(path.join(root, 'lovable', 'event_day_kit.md'), 'utf8');
    const drafts = [...kit.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
    const rules = JSON.parse(readFileSync(path.join(root, 'data', 'audit_rules.json'), 'utf8'));
    expect(drafts.length).toBeGreaterThan(0);
    for (const w of [...rules.forbidden_words.words, '가장 좋은', '최고']) expect(drafts, w).not.toContain(w);
    expect(drafts).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/);
    expect(drafts.match(/\[예시 데이터\]/g)?.length).toBe(3);
    expect(kit).toContain('EVENT_EMAIL_PLACEHOLDER');
  });

  test('first_prompt REVIEWS row format lists the D-51 source_type values', () => {
    const prompt = readFileSync(path.join(root, 'lovable', 'first_prompt.md'), 'utf8');
    expect(prompt).toContain('"source_type":"blog|youtube|community|article|survey"');
  });
});
