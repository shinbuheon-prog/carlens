// docs/ops/DEFECT_CLASSES.md D1 (live not updated; backlog F7): compares the commit that production is serving with
// origin/master and exits 1 when production is behind by more than the limit (default 2 days or 5 commits).
// The live commit comes from GitHub deployments that the Vercel integration records (environment "Production",
// newest one whose latest status is "success"). A failed or missing production deployment therefore shows up as lag,
// which is how D1 went unnoticed between #74 and #77.
//
// Usage: pnpm ops:deploy-lag [--max-days 2] [--max-commits 5] [--repo owner/name] [--assume-live <sha>]
//   --assume-live skips the GitHub lookup and treats <sha> as the live commit (to test the exit 1 path).
//   Needs the GitHub CLI (`gh`, logged in) and a fetch of origin. Exit 0 within limits, 1 over, 2 on setup errors.
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1]! : d; };
const MAX_DAYS = Number(opt('--max-days', '2'));
const MAX_COMMITS = Number(opt('--max-commits', '5'));

function die(msg: string): never { console.error(`deploy-lag: ${msg}`); process.exit(2); }
function run(cmd: string, a: string[]): string {
  try { return execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  catch (e) { die(`${cmd} ${a.slice(0, 2).join(' ')} failed: ${String((e as { stderr?: string }).stderr ?? e).trim().slice(0, 200)}`); }
}

function repoName(): string {
  const given = opt('--repo', '');
  if (given) return given;
  const m = run('git', ['remote', 'get-url', 'origin']).match(/github\.com[:/]([^/]+\/[^/.]+)(\.git)?$/);
  if (!m) die('origin is not a GitHub remote; pass --repo owner/name');
  return m[1]!;
}

type Deployment = { id: number; sha: string; created_at: string };
function liveDeployment(repo: string): { sha: string; at: string; failedSince: number } {
  const deps = JSON.parse(run('gh', ['api', `repos/${repo}/deployments?environment=Production&per_page=30`])) as Deployment[];
  let failedSince = 0;
  for (const d of deps) {
    const statuses = JSON.parse(run('gh', ['api', `repos/${repo}/deployments/${d.id}/statuses?per_page=1`])) as { state: string }[];
    if (statuses[0]?.state === 'success') return { sha: d.sha, at: d.created_at, failedSince };
    failedSince += 1; // newer production deployments that did not succeed (failure, error, still building)
  }
  die(`no successful Production deployment among the last ${deps.length}`);
}

const repo = repoName();
run('git', ['fetch', '--quiet', 'origin', 'master']);
const head = run('git', ['rev-parse', 'origin/master']);
const assumed = opt('--assume-live', '');
const live = assumed ? { sha: run('git', ['rev-parse', assumed]), at: 'assumed', failedSince: 0 } : liveDeployment(repo);
try { execFileSync('git', ['cat-file', '-e', `${live.sha}^{commit}`], { stdio: 'ignore' }); }
catch { die(`live commit ${live.sha.slice(0, 7)} is not in the local clone; fetch first`); }
const behind = Number(run('git', ['rev-list', '--count', `${live.sha}..${head}`]));
// age of the oldest master commit that production does not serve yet
const oldest = behind ? run('git', ['log', '--reverse', '--format=%cI', `${live.sha}..${head}`]).split('\n')[0]! : null;
const days = oldest ? (Date.now() - new Date(oldest).getTime()) / 86_400_000 : 0;

console.log(`repo ${repo}`);
console.log(`master   ${head.slice(0, 7)}`);
console.log(`live     ${live.sha.slice(0, 7)} (production deployment ${live.at})`);
if (live.failedSince) console.log(`newer production deployments without success: ${live.failedSince}`);
console.log(`behind   ${behind} commit(s)${oldest ? `, oldest undeployed ${oldest} (${days.toFixed(1)} days)` : ''}`);
const over = behind > MAX_COMMITS || days > MAX_DAYS;
console.log(`limit    ${MAX_DAYS} days or ${MAX_COMMITS} commits → ${over ? 'OVER (exit 1)' : 'within'}`);
process.exit(over ? 1 : 0);
