import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PUBLISH_GATES } from '../config/publish-gates';

// T2.10: static seeds in migration 0007 == supabase/seed/*.csv == config/publish-gates.ts.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/0007_seed_static.sql');

function csvRows(path: string): string[][] {
  return read(path)
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim() !== '' && !l.startsWith('#'))
    .map((l) => l.split(','));
}

function insertTuples(table: string): string[][] {
  const block = migration.split(`insert into ${table} `)[1]?.split(';')[0];
  if (!block) throw new Error(`insert into ${table} not found in 0007`);
  return [...block.matchAll(/\(([^()]*'[^()]*)\)/g)].map((m) =>
    [...m[1]!.matchAll(/'([^']*)'/g)].map((v) => v[1]!),
  );
}

describe('0007_seed_static.sql matches supabase/seed CSVs', () => {
  it('app_config', () => {
    expect(insertTuples('app_config')).toEqual(csvRows('supabase/seed/app_config.csv'));
  });

  it('markets', () => {
    expect(insertTuples('markets')).toEqual(csvRows('supabase/seed/markets.csv'));
  });

  it('state_transitions (34 rows)', () => {
    const rows = insertTuples('state_transitions');
    expect(rows).toHaveLength(34);
    expect(rows).toEqual(csvRows('supabase/seed/state_transitions.csv'));
  });
});

describe('app_config matches config/publish-gates.ts', () => {
  const cfg = Object.fromEntries(csvRows('supabase/seed/app_config.csv').map(([k, v]) => [k!, v!]));

  it.each([
    'MIN_INDEPENDENT_SOURCES',
    'MIN_COUNTRIES',
    'MIN_FACT_VERIFIED_RATIO',
    'EVIDENCE_COVERAGE',
    'MAPPING_COVERAGE',
    'STALE_FACT_DAYS_WARN',
    'STALE_FACT_DAYS_UPDATE',
  ] as const)('%s', (key) => {
    expect(Number(cfg[key])).toBe(PUBLISH_GATES[key]);
  });

  it('REQUIRE_KR_DELTA_SECTION', () => {
    expect(cfg.REQUIRE_KR_DELTA_SECTION).toBe(String(PUBLISH_GATES.REQUIRE_KR_DELTA_SECTION));
  });
});
