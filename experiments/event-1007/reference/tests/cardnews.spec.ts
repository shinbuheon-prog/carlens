import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { checkedFixture, root } from './helpers';

// D-57: build-cardnews.mjs (5 PNGs, 1080x1350) and audit-url --cardnews. Output goes to test-results only.
function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-cardnews.mjs'), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CARLENS_URL: '', ...env },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const pngSize = (f: string) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test.describe('build-cardnews (D-57)', () => {
  test.describe.configure({ timeout: 180_000 });

  test('without checked reviews: draft data, badge and source count on every card, DO-NOT-PUBLISH names, audit PASS', ({}, info) => {
    const out = path.join(info.outputDir, 'cards');
    const r = run(['--out', out]);
    expect(r.code, r.out).toBe(0);
    const pngs = readdirSync(out).filter((f) => f.endsWith('.png')).sort();
    expect(pngs).toEqual([
      'cardnews-1-cover-DO-NOT-PUBLISH.png', 'cardnews-2-bmw-common-DO-NOT-PUBLISH.png', 'cardnews-3-bmw-mixed-DO-NOT-PUBLISH.png',
      'cardnews-4-benz-DO-NOT-PUBLISH.png', 'cardnews-5-price-DO-NOT-PUBLISH.png',
    ]);
    for (const f of pngs) expect(pngSize(path.join(out, f))).toEqual([1080, 1350]);
    const html = readFileSync(path.join(out, 'cardnews.html'), 'utf8');
    expect(html.match(/<span class="badge">예시 · 원문 대조 전<\/span>/g)).toHaveLength(5);
    expect(html.match(/carlens beta · 출처 \d+개/g)).toHaveLength(5);
    expect(html).toContain('[행사 후 링크]');
    // no review sentence is copied: none of the draft summaries appears on a card
    const draft = JSON.parse(readFileSync(path.join(root, 'data', 'reviews.draft.json'), 'utf8')) as { claim_summary_ko: string }[];
    for (const d of draft) expect(html.includes(d.claim_summary_ko)).toBe(false);
    expect(r.out).toMatch(/"예시 · 원문 대조 전" 배지 \(확인 전 카드\)\s+PASS/);
    expect(r.out).toContain('결과: FAIL 0');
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

  test('audit-url --cardnews fails when a card lost its badge', ({}, info) => {
    const out = path.join(info.outputDir, 'cards');
    expect(run(['--out', out]).code).toBe(0);
    const page = path.join(out, 'cardnews.html');
    writeFileSync(page, readFileSync(page, 'utf8').replace('<span class="badge">예시 · 원문 대조 전</span>', ''));
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'audit-url.mjs'), page, '--cardnews', '--out', path.join(info.outputDir, 'audit')],
      { cwd: root, encoding: 'utf8' });
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).toContain('[FAIL] 1080 "예시 · 원문 대조 전" 배지 (확인 전 카드): 배지 없음: cover');
  });
});
