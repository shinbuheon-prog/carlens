import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture, root } from './helpers';

// D-57: build-cardnews.mjs (5 PNGs with checked reviews, 2 in rehearsal mode; 1080x1350) and audit-url --cardnews. Output goes to test-results only.
function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-cardnews.mjs'), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CARLENS_URL: '', ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const pngSize = (f: string) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test.describe('build-cardnews (D-57)', () => {
  test.describe.configure({ timeout: 180_000 });

  // r15 (D-75): without checked reviews the cards are built in rehearsal mode from the official price lists only.
  // reviews.draft.json is never used, so there are no sample cards and no DO-NOT-PUBLISH files.
  test('without checked reviews: rehearsal mode, 2 cards (cover notice + price), no draft, no numbers from reviews, audit PASS', ({}, info) => {
    const out = path.join(info.outputDir, 'cards');
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'cardnews-9-old-DO-NOT-PUBLISH.png'), 'stale');   // a leftover from an older run is removed
    const r = run(['--out', out]);
    expect(r.code, r.out).toBe(0);
    const pngs = readdirSync(out).filter((f) => f.endsWith('.png')).sort();
    expect(pngs).toEqual(['cardnews-1-cover.png', 'cardnews-2-price.png']);
    for (const f of pngs) expect(pngSize(path.join(out, f))).toEqual([1080, 1350]);
    const html = readFileSync(path.join(out, 'cardnews.html'), 'utf8');
    expect(html).toContain('후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다');
    expect(html).not.toContain('예시 · 원문 대조 전');
    expect(html).not.toMatch(/출처 \d+개 중 \d+개|샘플/);
    expect(html.match(/carlens beta · 공식 가격표 출처 \d+개/g)).toHaveLength(2);
    expect(html).toContain('[행사 후 링크]');
    const draft = JSON.parse(readFileSync(path.join(root, 'data', 'reviews.draft.json'), 'utf8')) as { claim_summary_ko: string }[];
    for (const d of draft) expect(html.includes(d.claim_summary_ko)).toBe(false);
    expect(r.out).toContain('리허설 모드(D-75)');
    expect(r.out).toMatch(/리허설 모드 수치 없음 \(D-75\)\s+PASS/);
    expect(r.out).toContain('결과: FAIL 0');
  });

  test('--mode normal without checked reviews stops before writing any card', ({}, info) => {
    const out = path.join(info.outputDir, 'cards');
    const r = run(['--out', out, '--mode', 'normal']);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('normal mode needs human-checked rows in reviews.json');
    expect(existsSync(path.join(out, 'cardnews.html'))).toBe(false);
  });

  test('with checked reviews: no badge, plain file names, CARLENS_URL only on the last card', ({}, info) => {
    const fx = checkedFixture(path.join(info.outputDir, 'fx'));
    const out = path.join(info.outputDir, 'cards');
    const r = run(['--out', out, '--data', fx.data], { CARLENS_URL: 'https://synthetic.invalid/carlens' });
    expect(r.code, r.out).toBe(0);
    const pngs = readdirSync(out).filter((f) => f.endsWith('.png'));
    expect(pngs).toHaveLength(5);
    expect(pngs.some((f) => f.includes('DO-NOT-PUBLISH'))).toBe(false);
    const html = readFileSync(path.join(out, 'cardnews.html'), 'utf8');
    expect(html).not.toContain('예시 · 원문 대조 전');
    expect(html.split('https://synthetic.invalid/carlens').length - 1).toBe(1);
    expect(html).toContain('data-card="price"');
  });

  // false-pass guards: a rehearsal card with a review number, or an unverified card without its badge, must FAIL
  test('audit-url --cardnews fails on a review number in rehearsal mode and on an unverified card without its badge', ({}, info) => {
    const out = path.join(info.outputDir, 'cards');
    expect(run(['--out', out]).code).toBe(0);
    const page = path.join(out, 'cardnews.html');
    const html = readFileSync(page, 'utf8');
    const audit = (p: string, tag: string) => spawnSync(process.execPath, [path.join(root, 'scripts', 'audit-url.mjs'), p, '--cardnews', '--out', path.join(info.outputDir, tag)],
      { cwd: root, encoding: 'utf8', env: { ...process.env, AUDIT_OFFLINE: '1' } });
    const leak = path.join(out, 'leak.html');
    writeFileSync(leak, html.replace('후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다', 'FIXTURE 승차감 출처 4개 중 3개'));
    const a = audit(leak, 'a1');
    expect(a.status, a.stdout).toBe(1);
    expect(a.stdout).toMatch(/\[FAIL\] 1080 리허설 모드 수치 없음 \(D-75\): 리허설 모드인데 카드에 있음/);
    const nobadge = path.join(out, 'nobadge.html');
    writeFileSync(nobadge, html.replace('data-card="cover" data-verified="true"', 'data-card="cover" data-verified="false"'));
    const b = audit(nobadge, 'a2');
    expect(b.status, b.stdout).toBe(1);
    expect(b.stdout).toContain('[FAIL] 1080 "예시 · 원문 대조 전" 배지 (확인 전 카드): 배지 없음: cover');
  });
});
