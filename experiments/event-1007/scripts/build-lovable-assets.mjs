// r15: collect the photos Lovable may use. Only human_checked:true and not rejected rows of data/images.json
// are copied to dist/lovable-assets/ (git-ignored, not committed), with credits.json next to them.
// Usage: node scripts/build-lovable-assets.mjs [--out <dir>] [--data <dir>]
// Limits are from the Lovable docs (checked 2026-10-02, https://docs.lovable.dev/features/projects/chat):
//   chat attachments: up to 10 files per message, images up to 15 MB in total per message, 20 MB per file (Free).
// Over a limit, the script only reports it with the two options (fewer photos per car, or smaller images)
// and changes nothing: the user decides.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOVABLE_LIMITS = { filesPerMessage: 10, imageBytesPerMessage: 15 * 1024 * 1024, bytesPerFileFree: 20 * 1024 * 1024 };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith('--')) { console.error(`build-lovable-assets: ${name} needs a value`); process.exit(1); }
  return path.resolve(args[i + 1]);
};
const out = opt('--out', path.join(ROOT, 'dist', 'lovable-assets'));
const dataDir = opt('--data', path.join(ROOT, 'data'));
const images = JSON.parse(readFileSync(path.join(dataDir, 'images.json'), 'utf8'));
const mb = (b) => (b / 1024 / 1024).toFixed(2) + ' MB';

const picked = images.filter((r) => r.human_checked === true && !r.rejected);
const skipped = images.length - picked.length;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const missing = [];
const copied = [];
for (const r of picked) {
  const src = path.join(ROOT, 'reference', r.image_url);
  if (!existsSync(src)) { missing.push(r.image_url); continue; }
  const name = path.basename(r.image_url);
  copyFileSync(src, path.join(out, name));
  copied.push({ file: name, car_slug: r.car_slug, bytes: statSync(src).size, license: r.license, license_url: r.license_url, author: r.author, source_page_url: r.source_page_url, changes: r.changes || null });
}
writeFileSync(path.join(out, 'credits.json'), JSON.stringify(copied, null, 2) + '\n');

const total = copied.reduce((s, c) => s + c.bytes, 0);
const biggest = copied.reduce((m, c) => (c.bytes > m.bytes ? c : m), { bytes: 0, file: '-' });
const perCar = {};
copied.forEach((c) => { perCar[c.car_slug] = (perCar[c.car_slug] || 0) + 1; });
console.log(`build-lovable-assets: ${copied.length}장 · ${mb(total)} -> ${path.relative(process.cwd(), out)}`);
console.log(`  제외: 확인 전·제외 ${skipped}장${missing.length ? ` · 파일 없음 ${missing.length}장 (${missing.join(', ')})` : ''}`);
console.log(`  가장 큰 파일: ${biggest.file} ${mb(biggest.bytes)}`);
Object.entries(perCar).forEach(([slug, n]) => console.log(`    ${slug}: ${n}장`));

const over = [];
if (copied.length > LOVABLE_LIMITS.filesPerMessage) over.push(`한 메시지 첨부 ${LOVABLE_LIMITS.filesPerMessage}장 초과(${copied.length}장)`);
if (total > LOVABLE_LIMITS.imageBytesPerMessage) over.push(`한 메시지 이미지 합계 15 MB 초과(${mb(total)})`);
if (biggest.bytes > LOVABLE_LIMITS.bytesPerFileFree) over.push(`파일 1개 20 MB 초과(${biggest.file})`);
if (!copied.length) {
  console.log('  LIMIT: 해당 없음 — 사용(human_checked:true)으로 확인된 사진이 없습니다. 사진 확인표(D-76)부터 진행하세요.');
} else if (!over.length) {
  console.log('  LIMIT: OK — 한 메시지(10장·15 MB 이내)로 첨부할 수 있습니다.');
} else {
  console.log(`  LIMIT: 초과 — ${over.join(' · ')}`);
  console.log('  선택지(결정 필요, 스크립트는 아무것도 줄이지 않음):');
  console.log('    1) 차종당 사진 수 줄이기 (예: 차종당 1장)');
  console.log('    2) 해상도 줄이기 (현재 최대 1600px)');
}
