// Before/after screenshots for one goal session.
// Usage: node scripts/goal/snap.mjs --session S3 --phase before|after [--base http://localhost:3100]
//   Without --base it starts `next dev` on port 3100 (from --root <checkout>, default this repo) and stops it afterwards.
//   Shots: every route of the session in goal/goal.json at 1280 and 390 wide, full page,
//   saved to docs/screens/<session>/<phase>-<route>-<width>.png, then docs/screens/<session>/README.md
//   is rewritten with a before/after table. A route that does not exist yet is shot as it is (404).
//   Admin routes: SNAP_STORAGE=.auth/editor.json (from node scripts/dev/login-state.ts) shows the signed-in pages;
//   SNAP_COOKIE="name=value; …" also works.
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const sessionId = opt('--session');
const phase = opt('--phase');
if (!sessionId || !['before', 'after'].includes(phase)) {
  console.error('usage: node scripts/goal/snap.mjs --session S3 --phase before|after [--base URL]');
  process.exit(1);
}
const goal = JSON.parse(readFileSync(path.join(ROOT, 'goal', 'goal.json'), 'utf8'));
const session = goal.sessions.find((s) => s.id === sessionId);
if (!session) { console.error(`unknown session ${sessionId}`); process.exit(1); }
const WIDTHS = [1280, 390];
// --extra adds routes that need an id known only at run time, e.g. --extra "/admin/claims?review=<uuid>"
const extra = args.flatMap((a, i) => (a === '--extra' && args[i + 1] ? [args[i + 1]] : []));
const routes = [...session.routes, ...extra];
const slug = (r) => (r === '/' ? 'home' : r.replace(/^\//, '').replace(/[?=].*$/, '').replace(/[^a-z0-9]+/gi, '_') + (r.includes('?') ? '_detail' : ''));
const outDir = path.join(ROOT, 'docs', 'screens', sessionId);
mkdirSync(outDir, { recursive: true });

let base = opt('--base');
let server;
async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url, { redirect: 'manual' }); if (r.status > 0) return true; } catch { /* not up yet */ }
    await new Promise((res) => setTimeout(res, 1000));
  }
  return false;
}
if (!base) {
  base = 'http://127.0.0.1:3100';
  // --root <checkout>: serve another checkout (e.g. the before worktree); the whole process tree is stopped at the end
  const serveRoot = opt('--root', ROOT);
  const logFile = path.join(tmpdir(), `carlens-snap-${sessionId}-${phase}.log`);
  const log = openSync(logFile, 'w');
  // next directly from apps/web: pnpm's task-state file breaks on long Windows paths (worktrees in the scratchpad)
  server = spawn('npx', ['next', 'dev', '-p', '3100', '-H', '127.0.0.1'], { cwd: path.join(serveRoot, 'apps', 'web'), shell: process.platform === 'win32', stdio: ['ignore', log, log] });
  if (!(await waitFor(`${base}/login`, 240000))) {
    console.error(`next dev did not start on :3100 (log: ${logFile})`);
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f']); else server.kill();
    process.exit(1);
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const shots = [];
try {
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, ...(process.env.SNAP_STORAGE ? { storageState: process.env.SNAP_STORAGE } : {}) });
    if (process.env.SNAP_COOKIE) {
      const host = new URL(base).hostname;
      await ctx.addCookies(process.env.SNAP_COOKIE.split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
        const i = p.indexOf('=');
        return { name: p.slice(0, i), value: p.slice(i + 1), domain: host, path: '/' };
      }));
    }
    const page = await ctx.newPage();
    for (const r of routes) {
      let status = 0;
      try {
        const resp = await page.goto(base + r, { waitUntil: 'networkidle', timeout: 60000 });
        status = resp ? resp.status() : 0;
      } catch (e) { status = -1; }
      // quality checks (docs/strategy §4.1): scroll through so lazy images load, then look for what a person would see as broken
      const qa = status > 0 ? await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 600));
        const imgs = [...document.images].filter((i) => i.getAttribute('src'));
        const broken = imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src'));
        const pending = imgs.filter((i) => !i.complete).length;
        const overflowX = document.documentElement.scrollWidth - window.innerWidth;
        const banned = document.body.innerText.match(/총점|종합 점수|1위|추천 차량|승자|최고의 차/g) ?? [];
        return { images: imgs.length, broken: broken.slice(0, 5), brokenCount: broken.length, pending, overflowX: overflowX > 1 ? overflowX : 0, banned: [...new Set(banned)] };
      }).catch(() => null) : null;
      const file = path.join(outDir, `${phase}-${slug(r)}-${w}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const issues = qa ? [qa.brokenCount && `깨진 이미지 ${qa.brokenCount}`, qa.pending && `로딩 안 끝난 이미지 ${qa.pending}`, qa.overflowX && `가로 넘침 ${qa.overflowX}px`, qa.banned.length && `금지 표현 ${qa.banned.join(',')}`].filter(Boolean) : [];
      shots.push({ route: r, w, status, file: path.basename(file), qa, issues });
      console.log(`  ${phase} ${r} ${w}px → ${status} ${path.relative(ROOT, file)}${issues.length ? `  ⚠ ${issues.join(' · ')}` : ''}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  if (server) { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f']); else server.kill(); }
}

// README with a before/after table (only images that exist)
const files = new Set(readdirSync(outDir));
const rows = [];
for (const r of routes) for (const w of WIDTHS) {
  const b = `before-${slug(r)}-${w}.png`;
  const a = `after-${slug(r)}-${w}.png`;
  rows.push(`| \`${r}\` ${w}px | ${files.has(b) ? `![before](${b})` : '—'} | ${files.has(a) ? `![after](${a})` : '—'} |`);
}
writeFileSync(path.join(outDir, 'README.md'), [
  `# ${sessionId} ${session.title} — before / after`,
  '',
  `scripts/goal/snap.mjs로 생성. 마지막 실행: ${phase} ${new Date().toISOString()}`,
  '',
  '| 화면 | before | after |',
  '|---|---|---|',
  ...rows,
  '',
  `## 품질 점검 (${phase})`,
  '',
  ...(shots.some((x) => x.issues.length) ? shots.filter((x) => x.issues.length).map((x) => `- ${x.route} ${x.w}px: ${x.issues.join(' · ')}`) : ['- 깨진 이미지·가로 넘침·금지 표현 없음']),
  '',
].join('\n'));
writeFileSync(path.join(outDir, `${phase}.json`), JSON.stringify(shots, null, 2) + '\n');
console.log(`snap: ${shots.length}장 → docs/screens/${sessionId}/`);
