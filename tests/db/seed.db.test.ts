// T3.3 acceptance: after the CSV seed, G60/W214 KR trims can be read; an empty price row is kept as a trim
// and only warned about (D-33); OFFICIAL sources are created from official_source_url (D-14); a CSV that differs
// from migration 0007 stops the run (C-15). Trim rows come from a SYNTHETIC fixture; the real trims_kr.csv is the human's (T3.1).
import { cpSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { localEnv, service } from './local';

const root = path.resolve(__dirname, '..', '..');
function seed(dir: string) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'seed.ts'), '--dir', dir], { cwd: root, encoding: 'utf8', env: { ...process.env } });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
function fixtureDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'carlens-seed-'));
  cpSync(path.join(root, 'supabase', 'seed'), dir, { recursive: true });
  cpSync(path.join(root, 'tests', 'fixtures', 'seed-synthetic', 'trims_kr.csv'), path.join(dir, 'trims_kr.csv'));
  return dir;
}

beforeAll(() => { localEnv(); });

describe('scripts/seed.ts', () => {
  it('seeds master data and KR trims; empty price -> trim only + warning; idempotent', async () => {
    const dir = fixtureDir();
    const first = seed(dir);
    expect(first.code, first.out).toBe(0);
    expect(first.out).toMatch(/generations 3 · KR trims 3/);
    expect(first.out).toContain('가격 빈 행: g60 FIXTURE G60 Trim B');
    const again = seed(dir);
    expect(again.code, again.out).toBe(0);
    expect(again.out).toContain('prices +0');

    const svc = service();
    const { data: g60 } = await svc.from('generations').select('id').eq('slug', 'g60').single();
    const { data: trims } = await svc.from('trims').select('name,drivetrain,powertrain,official_source_id,trim_price_history(price,currency,valid_from)').eq('generation_id', g60!.id).eq('market_code', 'KR').like('name', 'FIXTURE%').order('name');
    expect(trims!.map((t) => t.name)).toEqual(['FIXTURE G60 Trim A', 'FIXTURE G60 Trim B']);
    expect(trims![0]!.trim_price_history).toEqual([{ price: 10000000, currency: 'KRW', valid_from: '2026-09-01' }]);
    expect(trims![1]!.trim_price_history).toEqual([]);
    const { data: src } = await svc.from('sources').select('source_type,ingestion_method,rights_status,status').eq('id', trims![0]!.official_source_id).single();
    expect(src).toEqual({ source_type: 'OFFICIAL', ingestion_method: 'MANUAL_NOTE', rights_status: 'LINK_ONLY', status: 'NEW' });
  });

  it('stops when a static CSV differs from migration 0007', () => {
    const dir = fixtureDir();
    const f = path.join(dir, 'app_config.csv');
    writeFileSync(f, readFileSync(f, 'utf8').replace('MIN_COUNTRIES,2', 'MIN_COUNTRIES,3'));
    const r = seed(dir);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/app_config\.csv differs from migration 0007/);
  });

  it('refuses a non-local database without --allow-remote', () => {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'seed.ts')], { cwd: root, encoding: 'utf8', env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'https://project.fixture.invalid', SUPABASE_SERVICE_ROLE_KEY: 'not-a-key' } });
    expect(r.status).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toContain('refusing to seed project.fixture.invalid without --allow-remote');
  });
});
