// D-76: one local HTML sheet to check every photo in data/images.json (for non-developers).
// Usage: node scripts/make-photo-sheet.mjs [--out <file>] [--data <dir>]
//   default --out dist/photo-sheet/index.html (git-ignored, not committed). Open it in a browser.
//   Each row: thumbnail, car, file name, license, author, original page, photo_note, current status,
//   check items (face / number plate / shop sign readable?) and a 사용 / 제외 / 보류 choice.
//   The sheet writes the matching set-photo-checked command at the bottom; nothing is saved by the sheet itself.
//   No network request on load: thumbnails are local files, source pages are plain links.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith('--')) { console.error(`make-photo-sheet: ${name} needs a value`); process.exit(1); }
  return path.resolve(args[i + 1]);
};
const out = opt('--out', path.join(ROOT, 'dist', 'photo-sheet', 'index.html'));
const dataDir = opt('--data', path.join(ROOT, 'data'));
const images = JSON.parse(readFileSync(path.join(dataDir, 'images.json'), 'utf8'));
const cars = JSON.parse(readFileSync(path.join(dataDir, 'cars.json'), 'utf8')).cars;
const model = (slug) => (cars.find((c) => c.slug === slug) || {}).model || slug;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fileOf = (u) => path.basename(String(u || ''));
const assetsDir = path.join(ROOT, 'reference');
const rel = (u) => path.relative(path.dirname(out), path.join(assetsDir, u)).split(path.sep).join('/');
const status = (r) => (r.rejected ? '제외' : r.human_checked === true ? '사용(확인됨)' : '확인 전');

const rows = images.map((r, i) => {
  const f = fileOf(r.image_url);
  const exists = existsSync(path.join(assetsDir, r.image_url || ''));
  return `<tr data-file="${esc(f)}">
  <td>${i + 1}</td>
  <td>${exists ? `<a href="${esc(rel(r.image_url))}" target="_blank" rel="noopener noreferrer"><img src="${esc(rel(r.image_url))}" alt="${esc(model(r.car_slug))} 사진 ${i + 1}" loading="lazy"></a>` : '<b>파일 없음</b>'}</td>
  <td><b>${esc(model(r.car_slug))}</b><br><code>${esc(f)}</code><br>현재: <span class="st">${esc(status(r))}</span></td>
  <td>${esc(r.license)}<br>작성자: ${esc(r.author)}<br><a href="${esc(r.source_page_url)}" target="_blank" rel="noopener noreferrer">원본 페이지</a>${r.photo_note ? `<br><span class="note">${esc(r.photo_note)}</span>` : ''}</td>
  <td class="checks">
    <label><input type="checkbox" data-check="face"> 사람 얼굴이 선명하게 보인다</label>
    <label><input type="checkbox" data-check="plate"> 번호판 글자가 읽힌다</label>
    <label><input type="checkbox" data-check="shop"> 매장·행사 간판이 읽힌다</label>
  </td>
  <td class="pick">
    <label><input type="radio" name="p${i}" value="ok"> 사용</label>
    <label><input type="radio" name="p${i}" value="reject"> 제외</label>
    <label><input type="radio" name="p${i}" value="hold" checked> 보류</label>
  </td>
</tr>`;
}).join('\n');

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>carlens 사진 확인표</title>
<style>
body{font:15px/1.5 "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;margin:16px;color:#1b2230;background:#fff}
h1{font-size:22px;margin:0 0 6px}.lead{color:#5a6475;margin:0 0 12px}
table{border-collapse:collapse;width:100%}td{border-top:1px solid #e3e7ee;padding:8px;vertical-align:top}
img{width:240px;max-width:40vw;border-radius:8px;display:block}code{font-size:12px;word-break:break-all}
.note{color:#9a5b00}.checks label,.pick label{display:block;min-height:32px}
.warn{background:#fff6e5}.cmd{position:sticky;bottom:0;background:#f4f6fa;border:1px solid #d5dae3;border-radius:10px;padding:10px;margin-top:12px}
textarea{width:100%;font:13px monospace;min-height:70px}
</style></head><body>
<h1>사진 확인표 (D-76)</h1>
<p class="lead">사진 ${images.length}장. 각 사진의 라이선스·작성자·원본을 확인하고 "사용 / 제외 / 보류"를 고르세요. 사람 얼굴·번호판·매장 간판이 선명하게 읽히면 "제외"를 권합니다. 아래 명령을 복사해 터미널에서 실행하면 반영됩니다. 이 표는 아무것도 저장하지 않습니다.</p>
<table><tbody>
${rows}
</tbody></table>
<div class="cmd"><b>실행할 명령</b> (먼저 --dry-run으로 확인한 뒤, 마지막 줄의 --dry-run을 빼고 다시 실행)
<textarea id="cmd" readonly></textarea></div>
<script>
(function () {
  function update() {
    var ok = [], rej = [];
    document.querySelectorAll('tr[data-file]').forEach(function (tr) {
      var v = tr.querySelector('input[type=radio]:checked').value;
      var flagged = [].some.call(tr.querySelectorAll('input[data-check]'), function (c) { return c.checked; });
      tr.className = flagged ? 'warn' : '';
      if (v === 'ok') ok.push(tr.getAttribute('data-file'));
      if (v === 'reject') rej.push(tr.getAttribute('data-file'));
    });
    var parts = ['node scripts/set-photo-checked.mjs'];
    if (ok.length) parts.push('--ok ' + ok.join(','));
    if (rej.length) parts.push('--reject ' + rej.join(','));
    document.getElementById('cmd').value = (ok.length || rej.length) ? parts.join(' ') + ' --dry-run' : '(사용 또는 제외를 고르면 명령이 나타납니다)';
  }
  document.addEventListener('change', update);
  update();
})();
</script>
</body></html>
`;
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`make-photo-sheet: ${images.length}장 -> ${path.relative(process.cwd(), out)}`);
console.log(`  확인 전 ${images.filter((r) => r.human_checked !== true && !r.rejected).length} · 사용 ${images.filter((r) => r.human_checked === true && !r.rejected).length} · 제외 ${images.filter((r) => r.rejected).length}`);
