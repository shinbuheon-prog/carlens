// Backup deploy file for when the Lovable deploy fails (D-53): reference/index.html as one self-contained HTML.
// Usage: [EVENT_EMAIL=...] [BETA_END=...] node scripts/build-backup.mjs [--out <file>] [--page <html> --data <dir>]
//   default --out dist/carlens-single.html (dist/ is git-ignored, never committed)
//   --page/--data: build from another page and audit against another data folder (tests use FIXTURE copies)
//   1. runs embed-data.mjs so the current data/*.json is in the page (skipped with --page)
//      Photos with human_checked:true and a relative path are inlined as data: URIs so the file stays single.
//   2. EVENT_EMAIL replaces EVENT_EMAIL_PLACEHOLDER and the contact slot "[행사 전용 이메일 — 화면에서 입력]".
//      The value is never printed; logs show it masked. Unset -> placeholder stays, warning only.
//   3. BETA_END replaces the "[결정 필요]" slot (retention until the beta ends, D-43). Unset -> warning only.
//   4. runs audit-url.mjs on the result in local mode; exit 1 on any FAIL or any first-load external request.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSecrets, mask } from './lib/secrets.mjs';
import { detectMode, modeArg } from './lib/mode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMAIL_SLOTS = ['EVENT_EMAIL_PLACEHOLDER', '[행사 전용 이메일 — 화면에서 입력]'];
const BETA_SLOT = '[결정 필요]';

function fail(msg) { console.error(`build-backup: ${msg}`); process.exit(1); }
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
if (outIdx >= 0 && (!args[outIdx + 1] || args[outIdx + 1].startsWith('--'))) fail('--out needs a file path');
const out = path.resolve(outIdx >= 0 ? args[outIdx + 1] : path.join(ROOT, 'dist', 'carlens-single.html'));
const optArg = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`${name} needs a path`);
  return path.resolve(args[i + 1]);
};
const pageArg = optArg('--page');
const dataArg = optArg('--data');
// D-75: same mode rule as the page and audit-url. --mode rehearsal empties the review blocks in the output file.
let MODE;
try { MODE = detectMode(dataArg || path.join(ROOT, 'data'), modeArg(args)); } catch (e) { fail(e.message); }
console.log(`build-backup: 모드 ${MODE.mode}${MODE.forced ? ' (--mode)' : ''} · 확인된 후기 ${MODE.checked}행`);
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (s, sub) => s.split(sub).length - 1;

const pagePath = pageArg || path.join(ROOT, 'reference', 'index.html');
if (!pageArg) {
  const embed = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'embed-data.mjs')], { cwd: ROOT, encoding: 'utf8' });
  if (embed.status !== 0) fail(`embed-data failed: ${(embed.stderr || embed.stdout).trim()}`);
  console.log(`build-backup: ${embed.stdout.trim()}`);
}

let html = readFileSync(pagePath, 'utf8');
if (MODE.mode === 'rehearsal' && MODE.checked) {
  for (const id of ['reviews-data', 'comments-data']) {
    html = html.replace(new RegExp(String.raw`(<script type="application/json" id="${id}">\r?\n)[\s\S]*?(\r?\n</script>)`), (_, a, b) => a + '[]' + b);
  }
}

// D-54: checked photos become data: URIs (unchecked rows stay as they are and are never rendered).
const imgRe = /(<script type="application\/json" id="images-data">\r?\n)([\s\S]*?)(\r?\n<\/script>)/;
const imgBlock = html.match(imgRe);
if (imgBlock) {
  const rows = JSON.parse(imgBlock[2]);
  let inlined = 0;
  for (const r of rows) {
    if (r && r.human_checked === true && !r.rejected && typeof r.image_url === 'string' && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(r.image_url)) {
      const file = path.resolve(path.dirname(pagePath), r.image_url);
      const type = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }[path.extname(file).toLowerCase()];
      if (!type) fail(`unsupported image type: ${r.image_url}`);
      r.image_url = `data:${type};base64,${readFileSync(file).toString('base64')}`;
      inlined++;
    }
  }
  html = html.replace(imgRe, (_, a, _b, c) => a + JSON.stringify(rows, null, 2) + c);
  console.log(`  ✓ 확인된 사진 ${inlined}장을 파일 안에 포함`);
}

const email = (process.env.EVENT_EMAIL || '').trim();
if (email) {
  // Plain address only; quotes, angle brackets and spaces would break the HTML or the mailto link.
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(email)) fail('EVENT_EMAIL is not a plain email address (value not shown)');
  for (const slot of EMAIL_SLOTS) {
    const n = count(html, slot);
    html = html.split(slot).join(email);
    console.log(`  ✓ ${slot} ${n}곳 -> ${mask(email)}`);
  }
} else {
  for (const slot of EMAIL_SLOTS) if (html.includes(slot)) console.warn(`  ! 자리표시자 남음: ${slot} ${count(html, slot)}곳 (EVENT_EMAIL 미설정)`);
}

const betaEnd = (process.env.BETA_END || '').trim();
if (betaEnd) {
  if (betaEnd.length > 40 || /[\r\n]/.test(betaEnd)) fail('BETA_END must be one line of at most 40 characters');
  const n = count(html, BETA_SLOT);
  html = html.split(BETA_SLOT).join(escapeHtml(betaEnd));
  console.log(`  ✓ ${BETA_SLOT} ${n}곳 -> ${betaEnd}`);
} else if (html.includes(BETA_SLOT)) {
  console.warn(`  ! 자리표시자 남음: ${BETA_SLOT} ${count(html, BETA_SLOT)}곳 (BETA_END 미설정, 보유 기간 D-43 미결)`);
}
if (html.includes('EVENT_FORM_URL_PLACEHOLDER')) console.warn('  ! 자리표시자 남음: EVENT_FORM_URL_PLACEHOLDER (외부 폼 링크, 값 입력 방법 없음)');

// Nothing but the one event address may be in the file (G1).
const leaks = findSecrets(html).filter((h) => !(h.kind === 'email' && email && h.sample === mask(email)));
if (leaks.length) fail(`email or key pattern in the output: ${leaks.map((h) => `${h.kind} ${h.sample}`).join(', ')}; nothing written`);

mkdirSync(path.dirname(out), { recursive: true });
rmSync(out.replace(/\.html$/i, '') + '.audit-failed.html', { force: true });
writeFileSync(out, html);
console.log(`build-backup: ${path.relative(process.cwd(), out)} (${[...html].length.toLocaleString('ko-KR')}자)`);

const auditDir = path.join(path.dirname(out), 'audit');
const audit = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'audit-url.mjs'), out, '--out', auditDir, ...(dataArg ? ['--data', dataArg] : []), '--mode', MODE.mode], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, AUDIT_ALLOW_EMAIL: email },
});
const auditOut = (audit.stdout || '') + (audit.stderr || '');
process.stdout.write(email ? auditOut.split(email).join(mask(email)) : auditOut);
const report = (() => { try { return readFileSync(path.join(auditDir, 'audit-report.md'), 'utf8'); } catch { return ''; } })();
const external = report.split('\n').filter((l) => /^- \d+px: /.test(l) && !/: 0건$/.test(l));
// A failed build is renamed so the upload-ready name never holds a file that did not pass.
const reject = (msg) => {
  const failed = out.replace(/\.html$/i, '') + '.audit-failed.html';
  renameSync(out, failed);
  fail(`${msg}; renamed to ${path.basename(failed)}, do not publish`);
};
if (audit.status !== 0) reject(`audit-url reported FAIL (exit ${audit.status})`);
if (!report || external.length) reject(`first-load external requests are not 0: ${external.join(' ; ') || 'no report'}`);
console.log('build-backup: audit FAIL 0, first-load external requests 0');
