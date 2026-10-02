// D-76: apply the photo sheet decisions to data/images.json.
// Usage: node scripts/set-photo-checked.mjs [--ok a.webp,b.webp] [--reject c.webp] [--dry-run] [--data <dir>]
//   --ok      human_checked:true (and clears a previous rejected flag)
//   --reject  rejected:true, human_checked:false — kept in images.json for the record, never shown or bundled
//   names are file names of image_url (with or without .webp). Unknown names, a name in both lists or an
//   empty selection stop the run before anything is written.
//   After a real run with the default data folder, embed-data.mjs runs so the page matches images.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function fail(msg) { console.error(`set-photo-checked: ${msg}`); process.exit(1); }
const args = process.argv.slice(2);
const list = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return [];
  const out = [];
  for (let j = i + 1; j < args.length && !args[j].startsWith('--'); j++) out.push(...args[j].split(',').map((s) => s.trim()).filter(Boolean));
  if (!out.length) fail(`${name} needs file names`);
  return out;
};
const dryRun = args.includes('--dry-run');
const dataIdx = args.indexOf('--data');
const dataDir = dataIdx >= 0 && args[dataIdx + 1] ? path.resolve(args[dataIdx + 1]) : path.join(ROOT, 'data');
const ok = list('--ok');
const reject = list('--reject');
if (!ok.length && !reject.length) fail('give --ok and/or --reject file names (see the photo sheet)');
const both = ok.filter((n) => reject.map((x) => x.replace(/\.webp$/i, '')).includes(n.replace(/\.webp$/i, '')));
if (both.length) fail(`in both --ok and --reject: ${both.join(', ')}`);

const file = path.join(dataDir, 'images.json');
const images = JSON.parse(readFileSync(file, 'utf8'));
const key = (u) => path.basename(String(u || '')).replace(/\.webp$/i, '').toLowerCase();
const find = (n) => images.find((r) => key(r.image_url) === key(n));
const unknown = [...ok, ...reject].filter((n) => !find(n));
if (unknown.length) fail(`not in images.json: ${unknown.join(', ')}; nothing written`);

const changes = [];
for (const n of ok) {
  const r = find(n);
  if (r.human_checked !== true || r.rejected) changes.push(`사용  ${path.basename(r.image_url)} (${r.car_slug})`);
  r.human_checked = true;
  delete r.rejected;
}
for (const n of reject) {
  const r = find(n);
  if (!r.rejected) changes.push(`제외  ${path.basename(r.image_url)} (${r.car_slug})`);
  r.human_checked = false;
  r.rejected = true;
}
console.log(`set-photo-checked: 바뀌는 사진 ${changes.length}장${dryRun ? ' (dry run, 저장하지 않음)' : ''}`);
changes.forEach((c) => console.log(`  ${c}`));
const per = {};
images.forEach((r) => { per[r.car_slug] = per[r.car_slug] || { ok: 0, pending: 0, rejected: 0 }; per[r.car_slug][r.rejected ? 'rejected' : r.human_checked === true ? 'ok' : 'pending']++; });
console.log('  차종별 (사용/확인 전/제외):');
Object.entries(per).forEach(([slug, v]) => console.log(`    ${slug}: ${v.ok}/${v.pending}/${v.rejected}`));
if (dryRun) process.exit(0);
writeFileSync(file, JSON.stringify(images, null, 2) + '\n');
if (dataDir === path.join(ROOT, 'data')) {
  const e = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'embed-data.mjs')], { cwd: ROOT, encoding: 'utf8' });
  if (e.status !== 0) fail(`embed-data failed: ${(e.stderr || e.stdout).trim()}`);
  console.log(`  ${e.stdout.trim()}`);
} else {
  console.log('  embed-data 생략(--data로 다른 폴더를 지정함)');
}
