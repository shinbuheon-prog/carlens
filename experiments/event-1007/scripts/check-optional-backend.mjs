// Checks lovable/optional_backend.sql (D-53).
// Usage: node scripts/check-optional-backend.mjs [--exec] [--sql <file>]  (--sql: check another copy, used by tests)
//   default: static checks only (forbidden patterns, RLS lines, slugs = coming_soon cars in data/cars.json).
//   --exec: also runs the SQL and scripts/sql/optional_backend.check.sql in a throwaway database inside the
//           local Supabase Postgres container (docker), then drops that database. Never touches the carlens
//           database itself, never a remote project. Prints "NOT RUN" with the reason when docker is unavailable.
// Exit 1 on any static failure, any behaviour failure, or --exec that could not run.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSecrets } from './lib/secrets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sqlArg = process.argv.indexOf('--sql');
const sqlFile = sqlArg > 0 && process.argv[sqlArg + 1] ? path.resolve(process.argv[sqlArg + 1]) : path.join(ROOT, 'lovable', 'optional_backend.sql');
const checkFile = path.join(ROOT, 'scripts', 'sql', 'optional_backend.check.sql');
const sql = readFileSync(sqlFile, 'utf8');
const code = sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n'); // comments may mention what is banned

const problems = [];
const ok = (cond, label) => { console.log(`${cond ? 'ok' : 'NOT OK'} - static: ${label}`); if (!cond) problems.push(label); };

ok(!/service_role/i.test(sql), 'no service_role');
ok(!/grant\s[^;]*\b(select|all)\b[^;]*\bon\s+(table\s+)?(public\.)?notify_signups\b/i.test(code), 'no grant select/all on notify_signups');
ok(!/create\s+policy[^;]*\bon\s+(public\.)?notify_signups\b[^;]*\bfor\s+(select|all|update|delete)\b/i.test(code), 'no select/update/delete/all policy on notify_signups');
ok(/alter table public\.interest_counts enable row level security/i.test(code), 'RLS on interest_counts');
ok(/alter table public\.notify_signups enable row level security/i.test(code), 'RLS on notify_signups');
ok(/consent boolean not null check \(consent = true\)/i.test(code), 'consent must be true to store an email');
ok(/check \(count >= 0\)/i.test(code), 'count cannot go below 0');
ok(/returns table \(car_slug text, count integer\)/i.test(code), 'totals function returns car_slug and count only');
const definers = (code.match(/security definer/gi) || []).length;
ok(definers > 0 && definers === (code.match(/set search_path = public, pg_temp/gi) || []).length, 'every security definer function pins search_path = public, pg_temp');
ok(findSecrets(sql).length === 0 && findSecrets(readFileSync(checkFile, 'utf8')).length === 0, 'no email address or key in the SQL files');
const comingSoon = JSON.parse(readFileSync(path.join(ROOT, 'data', 'cars.json'), 'utf8')).cars.filter((c) => c.status === 'coming_soon').map((c) => c.slug);
const seeded = [...(code.match(/insert into public\.interest_counts \(car_slug\) values([\s\S]*?);/i) || ['', ''])[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
ok(JSON.stringify(seeded) === JSON.stringify(comingSoon), `seeded slugs equal coming_soon cars in data/cars.json (${comingSoon.length})`);

function execCheck() {
  const ps = spawnSync('docker', ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'], { encoding: 'utf8' });
  const container = ps.status === 0 ? ps.stdout.trim().split('\n').filter(Boolean)[0] : null;
  if (!container) {
    const why = ps.error ? ps.error.message : (ps.stderr || '').trim().split('\n')[0] || 'no running supabase_db_* container (run supabase start)';
    console.log(`NOT RUN - exec: ${why}`);
    return 'not-run';
  }
  const db = `carlens_optional_check_${process.pid}`;
  const psql = (database, input, extra = []) => spawnSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-q', ...extra],
    { input, encoding: 'utf8' });
  const created = psql('postgres', `create database ${db};`);
  if (created.status !== 0) { console.log(`NOT RUN - exec: cannot create throwaway database: ${created.stderr.trim()}`); return 'not-run'; }
  let passed = false;
  try {
    const apply = psql(db, sql);
    if (apply.status !== 0) { console.log(`NOT OK - exec: optional_backend.sql failed: ${apply.stderr.trim()}`); return false; }
    console.log(`ok - exec: optional_backend.sql applied in ${db} (${container})`);
    const check = psql(db, readFileSync(checkFile, 'utf8'));
    const lines = `${check.stdout}\n${check.stderr}`.split('\n').map((l) => l.replace(/^(psql:[^:]*:\d+: )?(NOTICE|ERROR):\s*/, '')).filter((l) => /^(not )?ok - /.test(l));
    lines.forEach((l) => console.log(`${l.startsWith('ok') ? 'ok' : 'NOT OK'} - exec: ${l.replace(/^(not )?ok - /, '')}`));
    passed = check.status === 0 && lines.length > 0 && lines.every((l) => l.startsWith('ok'));
    if (check.status !== 0 && !lines.some((l) => l.startsWith('not ok'))) console.log(`NOT OK - exec: ${check.stderr.trim().split('\n').pop()}`);
    return passed;
  } finally {
    const drop = psql('postgres', `drop database if exists ${db};`);
    console.log(drop.status === 0 ? `ok - exec: dropped ${db}` : `NOT OK - exec: could not drop ${db}: ${drop.stderr.trim()}`);
  }
}

let execResult = null;
if (process.argv.includes('--exec')) execResult = execCheck();
const staticOk = problems.length === 0;
console.log(`\nstatic: ${staticOk ? 'PASS' : `FAIL (${problems.length})`} · exec: ${execResult === null ? 'NOT RUN (no --exec)' : execResult === 'not-run' ? 'NOT RUN' : execResult ? 'PASS' : 'FAIL'}`);
// --exec that could not run is not a pass.
process.exit(staticOk && (execResult === null || execResult === true) ? 0 : 1);
