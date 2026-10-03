// Goal loop status: where the V1 build stands against goal/goal.json and what to do next.
// Usage: node scripts/goal/status.mjs [--checks] [--json]
//   --checks  also run pnpm test, supabase test db (when Docker is up) and the static guardrail greps
// Prints one NEXT line at the end: a session to run, a human step to wait for, or GOAL REACHED.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const goal = JSON.parse(readFileSync(path.join(ROOT, 'goal', 'goal.json'), 'utf8'));

function sh(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32', ...opts });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next' || n.startsWith('.')) continue;
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx|mjs|js)$/.test(n)) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

// Static guardrails (CLAUDE.md hard rules / carlens-session G1, G4, G6)
function guardrails() {
  const rows = [];
  const appFiles = walk(path.join(ROOT, 'apps', 'web', 'src'));
  const g1 = appFiles.filter((f) => !rel(f).endsWith('src/lib/db/server.ts') && /SUPABASE_SERVICE_ROLE_KEY/.test(readFileSync(f, 'utf8')));
  rows.push(['G1 service-role 키는 src/lib/db/server.ts에만', g1.length ? 'FAIL' : 'PASS', g1.map(rel).join(', ')]);
  const cons = walk(path.join(ROOT, 'packages', 'consensus'));
  const g4 = cons.filter((f) => /@anthropic-ai|anthropic|openai/i.test(readFileSync(f, 'utf8')));
  rows.push(['G4 consensus는 LLM을 부르지 않음', g4.length ? 'FAIL' : 'PASS', g4.map(rel).join(', ')]);
  const pub = appFiles.filter((f) => /src\/app\/(compare|cars|api\/v1\/(vehicles|consensus|compare|claims))/.test(rel(f)));
  const g6 = pub.filter((f) => {
    const t = readFileSync(f, 'utf8');
    return [...t.matchAll(/\.from\(\s*['"]([a-z_]+)['"]/g)].some((m) => !m[1].startsWith('v_'));
  });
  rows.push(['G6 공개 라우트는 v_* 뷰만', g6.length ? 'FAIL' : 'PASS', g6.map(rel).join(', ')]);
  const nextPub = appFiles.filter((f) => /NEXT_PUBLIC_[A-Z_]*SERVICE/.test(readFileSync(f, 'utf8')));
  rows.push(['G1b NEXT_PUBLIC_*에 service 키 없음', nextPub.length ? 'FAIL' : 'PASS', nextPub.map(rel).join(', ')]);
  return rows;
}

const result = { goal: goal.goal, sessions: goal.sessions.map(({ id, title, status, branch }) => ({ id, title, status, branch })), checks: [] };
if (args.includes('--checks')) {
  const t = sh('pnpm', ['test']);
  const m = t.out.match(/Tests\s+(\d+) passed(?: \((\d+)\))?/);
  result.checks.push(['pnpm test', t.code === 0 ? 'PASS' : 'FAIL', m ? `${m[1]} passed` : t.out.split('\n').slice(-4).join(' ')]);
  const docker = sh('docker', ['info', '--format', '{{.ServerVersion}}']);
  if (docker.code === 0) {
    const db = sh('supabase', ['test', 'db']);
    const n = db.out.match(/Tests=(\d+)/);
    result.checks.push(['supabase test db', /Result: PASS/.test(db.out) ? 'PASS' : 'FAIL', n ? `${n[1]} tests` : db.out.split('\n').slice(-3).join(' ')]);
  } else {
    result.checks.push(['supabase test db', '미실행', 'Docker 꺼짐']);
  }
  result.checks.push(...guardrails());
}

const human = goal.sessions.find((s) => s.status === 'human_wait');
const active = goal.sessions.find((s) => s.status === 'in_progress');
const next = goal.sessions.find((s) => s.status === 'todo');
const failing = result.checks.filter((c) => c[1] === 'FAIL');
if (failing.length) result.next = `FIX: ${failing.map((c) => c[0]).join(', ')}`;
else if (active) result.next = `CONTINUE ${active.id} (${active.title})`;
else if (human) result.next = `HUMAN ${human.id}: ${human.human.join(' / ')}`;
else if (next) result.next = `RUN ${next.id} (ticket ${next.ticket}, branch ${next.branch})`;
else result.next = 'GOAL REACHED';

if (args.includes('--json')) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`GOAL: ${goal.goal}\n`);
  for (const s of goal.sessions) console.log(`  ${s.id.padEnd(4)} ${s.status.padEnd(11)} ${s.title}`);
  if (result.checks.length) {
    console.log('\n검사:');
    for (const [name, st, detail] of result.checks) console.log(`  ${st.padEnd(5)} ${name}${detail ? ` — ${detail}` : ''}`);
  }
  const pending = goal.sessions.flatMap((s) => (s.pending_human ?? []).map((h) => `${s.id} ${h}`));
  if (pending.length) {
    console.log('\n사람 차례(반복은 멈추지 않음, S10 전까지 필요):');
    for (const p of pending) console.log(`  - ${p}`);
  }
  console.log(`\nNEXT: ${result.next}`);
}
