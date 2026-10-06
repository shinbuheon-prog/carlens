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
function seed(dir: string, ...extra: string[]) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'seed.ts'), '--dir', dir, ...extra], { cwd: root, encoding: 'utf8', env: { ...process.env } });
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
    expect(first.out).toMatch(/generations \d+ · KR trims 3 /); // the catalog (Phase 2) grows; the fixture trims stay 3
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

  it('draft first, verified later: the rerun fills the price row source/verified_at; a changed price stops the run', async () => {
    const dir = fixtureDir();
    const f = path.join(dir, 'trims_kr.csv');
    const tag = Date.now().toString(36);
    const row = (url: string, at: string, price = '30000000') => `w214,KR,FIXTURE W214 Draft ${tag},"{""fuel"":""gasoline""}",RWD,${price},KRW,2026-09-10,${url},${at}`;
    const header = readFileSync(f, 'utf8').split('\n')[0];
    writeFileSync(f, `${header}\n${row('', '')}\n`);
    expect(seed(dir).code).toBe(0);
    writeFileSync(f, `${header}\n${row(`https://price-list.fixture.invalid/w214-${tag}`, '2026-10-03T15:00:00+09:00')}\n`);
    const verified = seed(dir);
    expect(verified.code, verified.out).toBe(0);
    expect(verified.out).toContain('prices +0 (filled 1)');
    const svc = service();
    const { data: t } = await svc.from('trims').select('verified_at,official_source_id,trim_price_history(price,source_id,verified_at)').eq('name', `FIXTURE W214 Draft ${tag}`).single();
    expect(t!.verified_at).not.toBeNull();
    expect(t!.trim_price_history).toHaveLength(1);
    expect(t!.trim_price_history[0]).toMatchObject({ price: 30000000, source_id: t!.official_source_id });
    expect(t!.trim_price_history[0]!.verified_at).not.toBeNull();
    writeFileSync(f, `${header}\n${row(`https://price-list.fixture.invalid/w214-${tag}`, '2026-10-03T15:00:00+09:00', '31000000')}\n`);
    const changed = seed(dir);
    expect(changed.code).toBe(1);
    expect(changed.out).toMatch(/price 31000000 differs from stored 30000000/);
  }, 120_000);

  it('G2-1: a price change with a new valid_from keeps the old row and closes it the day before; one current price', async () => {
    const dir = fixtureDir();
    const f = path.join(dir, 'trims_kr.csv');
    const tag = Date.now().toString(36);
    const row = (price: string, from: string) => `w214,KR,FIXTURE W214 History ${tag},"{""fuel"":""gasoline""}",RWD,${price},KRW,${from},https://price-list.fixture.invalid/hist-${tag},2026-10-06T12:00:00+09:00`;
    const header = readFileSync(f, 'utf8').split('\n')[0];
    writeFileSync(f, `${header}\n${row('40000000', '2026-09-01')}\n`);
    expect(seed(dir).code).toBe(0);
    writeFileSync(f, `${header}\n${row('41500000', '2026-10-01')}\n`); // the CSV holds the current price only
    const next = seed(dir);
    expect(next.code, next.out).toBe(0);
    expect(next.out).toContain('prices +1');
    const svc = service();
    const { data: t } = await svc.from('trims').select('id,trim_price_history(price,valid_from,valid_to)').eq('name', `FIXTURE W214 History ${tag}`).single();
    const hist = [...t!.trim_price_history].sort((a, b) => a.valid_from.localeCompare(b.valid_from));
    expect(hist).toEqual([{ price: 40000000, valid_from: '2026-09-01', valid_to: '2026-09-30' }, { price: 41500000, valid_from: '2026-10-01', valid_to: null }]);
    const { data: cur } = await svc.from('browse_current_prices').select('price').eq('trim_id', t!.id);
    expect(cur).toEqual([{ price: 41500000 }]);
  }, 120_000);

  it('sources.csv generation_slug goes to metadata like the Source Inbox; an unknown slug stops the run', async () => {
    const dir = fixtureDir();
    const f = path.join(dir, 'sources.csv');
    const tag = Date.now().toString(36);
    const header = 'canonical_url,source_type,publisher,reviewer_name,country_code,language,title,published_at,ingestion_method,rights_status,generation_slug';
    writeFileSync(f, `${header}\nhttps://review.fixture.invalid/seed-${tag},ARTICLE,SYNTHETIC Pub,SYNTHETIC Reviewer,US,en,SYNTHETIC title,2024-01-01,ARTICLE,UNKNOWN,w214\n`);
    const ok = seed(dir);
    expect(ok.code, ok.out).toBe(0);
    const { data: s } = await service().from('sources').select('status,rights_status,metadata').eq('canonical_url', `https://review.fixture.invalid/seed-${tag}`).single();
    expect(s).toEqual({ status: 'NEW', rights_status: 'UNKNOWN', metadata: { reviewer_name: 'SYNTHETIC Reviewer', generation_slug: 'w214' } });
    writeFileSync(f, `${header}\nhttps://review.fixture.invalid/seed-bad-${tag},ARTICLE,SYNTHETIC Pub,,US,en,,,ARTICLE,UNKNOWN,nope\n`);
    const bad = seed(dir);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('unknown generation_slug nope');
  });

  it('--prune withdraws a photo that left the CSV (never deletes), restores it when it comes back, and records the run', async () => {
    const svc = service();
    const tag = Date.now().toString(36);
    const page = `https://commons.wikimedia.org/wiki/File:PRUNE_FIXTURE_${tag}.jpg`; // fixture row, not in the CSV
    const { data: g } = await svc.from('generations').select('id').eq('slug', 'g60').single();
    const { data: im } = await svc.from('vehicle_images').insert({ generation_id: g!.id, image_url: `https://commons.wikimedia.org/wiki/Special:FilePath/PRUNE_FIXTURE_${tag}.jpg`, source_page_url: page, license: 'CC BY-SA 4.0', retrieved_at: '2026-10-05' }).select('id').single();
    const dir = fixtureDir();
    const warn = seed(dir);
    expect(warn.code, warn.out).toBe(0);
    expect(warn.out).toContain('run with --prune');
    expect((await svc.from('vehicle_images').select('withdrawn_at').eq('id', im!.id).single()).data!.withdrawn_at).toBeNull();
    const run = seed(dir, '--prune');
    expect(run.code, run.out).toBe(0);
    expect((await svc.from('vehicle_images').select('withdrawn_at').eq('id', im!.id).single()).data!.withdrawn_at).not.toBeNull();
    const { data: last } = await svc.from('seed_runs').select('status,pruned').order('started_at', { ascending: false }).limit(1).single();
    expect(last!.status).toBe('SUCCEEDED');
    expect(last!.pruned).toContain(page);
    const csvPath = path.join(dir, 'vehicle_images.csv');
    writeFileSync(csvPath, `${readFileSync(csvPath, 'utf8').trimEnd()}
g60,https://commons.wikimedia.org/wiki/Special:FilePath/PRUNE_FIXTURE_${tag}.jpg,,${page},CC BY-SA 4.0,,,,,90,2026-10-05
`);
    expect(seed(dir, '--prune').code).toBe(0);
    const { data: back } = await svc.from('vehicle_images').select('withdrawn_at').eq('id', im!.id);
    expect(back).toEqual([{ withdrawn_at: null }]); // restored, still one row
    await svc.from('vehicle_images').delete().eq('id', im!.id);
  }, 120_000);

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

  it('refuses a key without a URL instead of silently seeding the local stack (lessons 2026-10-04)', () => {
    const env: NodeJS.ProcessEnv = { ...process.env, SUPABASE_SERVICE_ROLE_KEY: 'not-a-key' };
    delete env.NEXT_PUBLIC_SUPABASE_URL;
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'seed.ts'), '--allow-remote'], { cwd: root, encoding: 'utf8', env });
    expect(r.status).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toContain('only the key is set');
  });
});
