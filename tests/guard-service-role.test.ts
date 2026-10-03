// T3.5 / CLAUDE.md rule 5 / G1: SUPABASE_SERVICE_ROLE_KEY is read only in apps/web/src/lib/db/server.ts,
// serviceClient is never used by a client component, and no NEXT_PUBLIC_* name carries a service key.
// (Repo-local lint: a test that scans the source, so it runs with `pnpm test` without an extra linter.)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PUBLIC_VIEWS, PREVIEW_VIEWS } from '../apps/web/src/lib/public/data';

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'apps', 'web', 'src');
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(n) && !/\.test\.ts$/.test(n)) out.push(p);
  }
  return out;
}
const files = walk(src).map((f) => ({ rel: path.relative(root, f).split(path.sep).join('/'), text: readFileSync(f, 'utf8') }));

describe('service-role key boundary (G1)', () => {
  it('only src/lib/db/server.ts mentions SUPABASE_SERVICE_ROLE_KEY', () => {
    expect(files.filter((f) => f.text.includes('SUPABASE_SERVICE_ROLE_KEY')).map((f) => f.rel)).toEqual(['apps/web/src/lib/db/server.ts']);
  });
  it('no client component imports the service client', () => {
    const client = files.filter((f) => /^\s*['"]use client['"]/m.test(f.text));
    expect(client.length).toBeGreaterThan(0);
    expect(client.filter((f) => /lib\/db\/server|serviceClient/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
  it('no NEXT_PUBLIC_* variable name refers to a service or secret key', () => {
    expect(files.filter((f) => /NEXT_PUBLIC_[A-Z_]*(SERVICE|SECRET)/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
});

// T7.1 / G6 / CLAUDE.md rule 6: public routes and the code they use read only v_* views.
describe('public data boundary (G6)', () => {
  const pub = files.filter((f) => /apps\/web\/src\/(app\/(compare|cars|sitemap|robots)|app\/api\/v1\/(vehicles|generations|compare)|lib\/public|components\/public)/.test(f.rel));
  it('covers the public files', () => {
    expect(pub.length).toBeGreaterThanOrEqual(10);
  });
  it('every .from("…") in public code is a v_* view; no service client', () => {
    const bad = pub.flatMap((f) => [...f.text.matchAll(/\.from\(\s*(['"`])([^'"`]+)\1/g)].map((m) => m[2]!).filter((t) => !t.startsWith('v_')).map((t) => `${f.rel}: ${t}`));
    expect(bad).toEqual([]);
    expect(pub.filter((f) => /lib\/db\/server|serviceClient/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
  it('the view names passed as variables are v_* too (preview twins end in _preview)', () => {
    expect(Object.values(PUBLIC_VIEWS).every((v) => v.startsWith('v_') && !v.endsWith('_preview'))).toBe(true);
    expect(Object.values(PREVIEW_VIEWS).every((v) => v.startsWith('v_') && v.endsWith('_preview'))).toBe(true);
  });
});
