import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// D-50 tooling: scripts/validate-reviews.mjs and scripts/set-checked.mjs (FIXTURE data only).
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const fixture = (f: string) => path.join(root, 'tests', 'fixtures', f);
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

function run(script: string, args: string[]) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

test.describe('validate-reviews (D-50)', () => {
  test('passes on the valid FIXTURE and prints source rows and N/M summary', () => {
    const r = run('validate-reviews.mjs', [fixture('reviews-valid.fixture.json')]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('ERRORS: none');
    expect(r.out).toMatch(/1\s+2\s+bmw-5-g60\s+https:\/\/fixture\.invalid\/valid-1/);
    expect(r.out).toMatch(/bmw-5-g60: N = 2/);
    expect(r.out).toMatch(/RIDE\s+1\s+1\s+mixed/);
    expect(r.out).toContain('OK: no errors');
  });

  for (const [file, message] of [
    ['reviews-bad-enum.fixture.json', 'dimension "COMFORT" is not a claim_dimension value'],
    ['reviews-bad-kr-dimension.fixture.json', 'KR dimension RESIDUAL is only allowed from KR hosts'],
    ['reviews-bad-http.fixture.json', 'source_url must be an https URL'],
    ['reviews-bad-source-type.fixture.json', 'source_type "podcast" must be one of blog|youtube|community|article|survey (D-51)'],
  ] as const) {
    test(`fails on ${file}`, () => {
      const r = run('validate-reviews.mjs', [fixture(file)]);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toContain(message);
      expect(r.out).toContain('FAIL: 1 file(s) with errors');
    });
  }

  test('accepts every D-51 source_type value', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const rows = JSON.parse(readFileSync(fixture('reviews-valid.fixture.json'), 'utf8'));
    const types = ['blog', 'youtube', 'community', 'article', 'survey'];
    const f = path.join(info.outputDir, 'types.json');
    writeFileSync(f, JSON.stringify(types.map((t, i) => ({ ...rows[0], source_type: t, source_url: `https://fixture.invalid/type-${i}` })), null, 2));
    const r = run('validate-reviews.mjs', [f]);
    expect(r.code, r.out).toBe(0);
  });

  test('reports a same-source positive/negative tie as a warning, not an error', () => {
    const r = run('validate-reviews.mjs', [fixture('reviews.fixture.json')]);
    // reviews.fixture.json also has an invalid dimension on purpose (page test data), so it fails;
    // the tie line must still be a warning.
    expect(r.out).toMatch(/! tie check: bmw-5-g60 RIDE has positive 1 \/ negative 1 .*tie, excluded from N and M/);
  });
});

test.describe('set-checked (D-50)', () => {
  test('writes only the chosen sources with human_checked:true and never changes the draft', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const draft = path.join(info.outputDir, 'draft.json');
    copyFileSync(fixture('reviews-valid.fixture.json'), draft);
    const before = sha(draft);
    const out = path.join(info.outputDir, 'reviews.json');

    const r = run('set-checked.mjs', [draft, '--sources', '1,https://web.getcha.kr/FIXTURE-1', '--out', out]);
    expect(r.code, r.out).toBe(0);
    const rows = JSON.parse(readFileSync(out, 'utf8'));
    expect(rows.map((x: { source_url: string }) => x.source_url)).toEqual([
      'https://fixture.invalid/valid-1', 'https://fixture.invalid/valid-1', 'https://web.getcha.kr/FIXTURE-1',
    ]);
    expect(rows.every((x: { human_checked: boolean }) => x.human_checked === true)).toBe(true);
    expect(rows.some((x: { source_url: string }) => x.source_url.endsWith('valid-2'))).toBe(false);
    expect(sha(draft)).toBe(before);
  });

  test('--dry-run writes nothing', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const out = path.join(info.outputDir, 'dry.json');
    const r = run('set-checked.mjs', [fixture('reviews-valid.fixture.json'), '--sources', '2', '--out', out, '--dry-run']);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('dry run, not written');
    expect(existsSync(out)).toBe(false);
  });

  test('--sources-file selects sources from a JSON array (URLs and numbers) and never changes the draft', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const draft = path.join(info.outputDir, 'draft.json');
    copyFileSync(fixture('reviews-valid.fixture.json'), draft);
    const before = sha(draft);
    const list = path.join(info.outputDir, 'verified.json');
    writeFileSync(list, JSON.stringify(['https://fixture.invalid/valid-2', 3]));
    const out = path.join(info.outputDir, 'reviews.json');

    const dry = run('set-checked.mjs', [draft, '--sources-file', list, '--out', out, '--dry-run']);
    expect(dry.code, dry.out).toBe(0);
    expect(existsSync(out)).toBe(false);

    const r = run('set-checked.mjs', [draft, '--sources-file', list, '--out', out]);
    expect(r.code, r.out).toBe(0);
    const rows = JSON.parse(readFileSync(out, 'utf8'));
    expect(rows.map((x: { source_url: string }) => x.source_url)).toEqual(['https://fixture.invalid/valid-2', 'https://web.getcha.kr/FIXTURE-1']);
    expect(rows.every((x: { human_checked: boolean }) => x.human_checked === true)).toBe(true);
    expect(sha(draft)).toBe(before);
  });

  test('--sources-file aborts on unknown sources, empty lists and non-array files', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const out = path.join(info.outputDir, 'never.json');
    const cases: [unknown, string][] = [
      [['https://fixture.invalid/not-in-draft'], 'source URL not in draft'],
      [[42], 'source number 42 does not exist'],
      [[], 'no sources selected'],
      [{ sources: [1] }, 'must be a JSON array'],
      [[true], 'entry must be a URL string or an integer'],
    ];
    cases.forEach(([content, message], i) => {
      const list = path.join(info.outputDir, `list-${i}.json`);
      writeFileSync(list, JSON.stringify(content));
      const r = run('set-checked.mjs', [fixture('reviews-valid.fixture.json'), '--sources-file', list, '--out', out]);
      expect(r.code, r.out).toBe(1);
      expect(r.out).toContain(message);
    });
    expect(existsSync(out)).toBe(false);
  });

  test('data/verified_sources.json ships as an empty example array', () => {
    expect(JSON.parse(readFileSync(path.join(root, 'data', 'verified_sources.json'), 'utf8'))).toEqual([]);
  });

  test('stops before writing when the draft has validation errors or the source is unknown', ({}, info) => {
    mkdirSync(info.outputDir, { recursive: true });
    const out = path.join(info.outputDir, 'never.json');
    const bad = run('set-checked.mjs', [fixture('reviews-bad-http.fixture.json'), '--sources', '1', '--out', out]);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('nothing written');
    const unknown = run('set-checked.mjs', [fixture('reviews-valid.fixture.json'), '--sources', '9', '--out', out]);
    expect(unknown.code).toBe(1);
    expect(existsSync(out)).toBe(false);
  });
});
