// Card news (D-57): 5 PNGs (6 with the expert card, D-70~D-72) at 1080x1350 built from data with Playwright (local Chrome).
// Usage: [CARLENS_URL=https://...] node scripts/build-cardnews.mjs [--out <dir>] [--data <dir>] [--mode rehearsal|normal]
//   default --out dist/cardnews (git-ignored). Cards: cover / BMW common / BMW mixed / Benz / price ladder + link.
//   Reviews: human_checked:true rows of reviews.json only (r15: the draft is never used, in any mode).
//   D-75 rehearsal mode (no checked review, or --mode rehearsal): only a cover without numbers and the price card.
//   Wording is generated from dimension labels and counts only; no review sentence is copied.
//   CARLENS_URL (the deployed URL) goes on the last card; it is never stored in the repo.
//   After rendering, audit-url --cardnews checks badges, source counts, forbidden words and requests; exit 1 on FAIL.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { loadContext, summarize } from './lib/reviews.mjs';
import { commentList } from './lib/comments.mjs';
import { REHEARSAL_NOTICE, detectMode, modeArg } from './lib/mode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BADGE = '예시 · 원문 대조 전';
function fail(msg) { console.error(`build-cardnews: ${msg}`); process.exit(1); }
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`${name} needs a path`);
  return path.resolve(args[i + 1]);
};
const outDir = opt('--out', path.join(ROOT, 'dist', 'cardnews'));
const dataDir = opt('--data', path.join(ROOT, 'data'));
const readJson = (f, fallback) => (existsSync(path.join(dataDir, f)) ? JSON.parse(readFileSync(path.join(dataDir, f), 'utf8')) : fallback);

const cars = readJson('cars.json').cars;
const trims = readJson('trims_preview.json').trims;
const labels = readJson('dimension_labels.json');
const checked = readJson('reviews.json', []).filter((r) => r && r.human_checked === true);
let MODE;
try { MODE = detectMode(dataDir, modeArg(args)).mode; } catch (e) { fail(e.message); }
const rehearsal = MODE === 'rehearsal';
// r15: unchecked reviews and sample numbers never reach a card; every card is built from checked data only
const verified = true;
const rows = rehearsal ? [] : checked;
if (!rehearsal && !rows.length) fail('normal mode needs human-checked rows in reviews.json (or use --mode rehearsal)');
const ctx = { ...loadContext(), carSlugs: cars.map((c) => c.slug) };
const summary = summarize(rows, ctx, { checkedOnly: false });
const siteUrl = (process.env.CARLENS_URL || '').trim();
if (siteUrl && !/^https:\/\/[^\s"<>]+$/.test(siteUrl)) fail('CARLENS_URL must be an https URL');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 은/는 by the last Hangul syllable (no batchim -> 는)
const topic = (w) => {
  const ch = [...w].reverse().find((c) => c >= '가' && c <= '힣');
  return w + (ch && (ch.charCodeAt(0) - 0xac00) % 28 ? '은' : '는');
};
const label = (d) => labels[d] || d;
const car = (slug) => cars.find((c) => c.slug === slug);
const name = (slug) => { const c = car(slug); return c.model + (c.generation ? ' ' + c.generation : ''); };
const sumFor = (slug) => summary.find((x) => x.car === slug) || { N: 0, lines: [] };
const sourcesTotal = new Set(rows.map((r) => r.source_url)).size;

function bars(lines, N) {
  return lines.map((l) => {
    const tot = N || 1; // share of all counted sources, so the grey rest shows sources without a vote here
    return `<div class="dim"><div class="dh"><b>${esc(label(l.dimension))}</b><span>좋다 ${l.positive} · 아쉽다 ${l.negative} (출처 ${N}개 중)</span></div>
      <div class="split"><i class="p" style="width:${Math.round(l.positive / tot * 100)}%"></i><i class="n" style="width:${Math.round(l.negative / tot * 100)}%"></i></div></div>`;
  }).join('');
}
// checkedOnly: the card is built from human-checked rows only (expert card), so it needs no badge
function card(id, n, kicker, title, body, sources, checkedOnly = false, sourceLabel = '출처') {
  const ok = verified || checkedOnly;
  return `<section class="card" data-card="${id}" data-verified="${ok}">
    ${ok ? '' : `<span class="badge">${BADGE}</span>`}
    <p class="kicker">${esc(kicker)}</p><h1>${title}</h1>${body}
    <footer><span>carlens beta · ${sourceLabel} ${sources}개</span><span>${n}/__TOTAL__</span></footer></section>`;
}

const bmw = sumFor('bmw-5-g60');
const benz = sumFor('benz-e-w214');
const common = (s) => s.lines.filter((l) => l.kind === 'common');
const mixed = (s) => s.lines.filter((l) => l.kind === 'mixed');
const headline = (list, kind) => (list.length
  ? `${esc(topic(label(list[0].dimension)))}<br>${kind === 'mixed' ? '평가가 갈려요' : `출처 ${Math.max(list[0].positive, list[0].negative)}곳이 같은 평가를 했어요`}`
  : (kind === 'mixed' ? '엇갈린 항목이<br>아직 없어요' : '출처 3곳 이상이 같은<br>평가를 한 항목이 아직 없어요'));
const refNote = (s) => (s.lines.some((l) => l.kind === 'reference') ? '<p class="note">출처가 3개 미만인 항목은 참고 의견으로만 표시해요.</p>' : '');

function ladder() {
  const pick = (slug) => {
    const r = trims.filter((t) => t.car_slug === slug && t.price_krw != null).sort((a, b) => a.price_krw - b.price_krw);
    return r.length > 2 ? [r[0], r[Math.floor(r.length / 2)], r[r.length - 1]] : r;
  };
  const max = Math.max(...trims.map((t) => t.price_krw || 0));
  const row = (t, cls) => `<div class="lrow"><span class="ln">${esc(t.trim_name)}</span><i class="lb ${cls}" style="width:${Math.round(t.price_krw / max * 62)}%"></i><span class="lv">${(t.price_krw / 1e6).toFixed(1)}</span></div>`;
  return `<div class="ladder">${pick('bmw-5-g60').map((t) => row(t, 'bmw')).join('')}<div class="gap"></div>${pick('benz-e-w214').map((t) => row(t, 'benz')).join('')}</div>
    <p class="note">단위 백만원 · 공식 가격표 기준 · 벤츠는 VAT 여부 미확인 · 막대 길이는 가격만 나타내며 평가가 아닙니다</p>`;
}

const priceSources = new Set(trims.filter((t) => ['bmw-5-g60', 'benz-e-w214'].includes(t.car_slug)).map((t) => t.price_source_note)).size;
const cards = rehearsal ? [
  // D-75: no review numbers in rehearsal mode — a plain cover and the official price card only
  card('cover', 1, 'REVIEW INTELLIGENCE', '공통과 엇갈림을<br>원문 확인부터 정리하고 있어요',
    `<p class="lead">${esc(name('bmw-5-g60'))} · ${esc(name('benz-e-w214'))}<br>${esc(REHEARSAL_NOTICE)}</p>`, priceSources, true, '공식 가격표 출처'),
  card('price', 2, '한국 트림 · 공식 가격 (백만원)', '트림별 공식 가격', `${ladder()}<p class="cta">${siteUrl ? esc(siteUrl) : 'carlens 보러 가기 → [행사 후 링크]'}</p>`, priceSources, true, '공식 가격표 출처'),
] : [
  card('cover', 1, 'REVIEW INTELLIGENCE', `후기 출처 ${sourcesTotal}곳을 읽고<br>공통과 엇갈림만 정리했어요`,
    `<p class="lead">${esc(name('bmw-5-g60'))} · ${esc(name('benz-e-w214'))}<br>모든 요약에 원문 링크가 붙습니다.</p><div class="ph">사진은 라이선스 확인 후 작성자·라이선스와 함께 넣습니다</div>`, sourcesTotal),
  card('bmw-common', 2, `${name('bmw-5-g60')} · 공통`, headline(common(bmw), 'common'), bars(common(bmw).slice(0, 3), bmw.N) + refNote(bmw), bmw.N),
  card('bmw-mixed', 3, `${name('bmw-5-g60')} · 엇갈림`, headline(mixed(bmw), 'mixed'), bars(mixed(bmw).slice(0, 3), bmw.N) + '<p class="note">좋다·아쉽다 모두 출처 링크로 확인할 수 있어요.</p>', bmw.N),
  card('benz', 4, name('benz-e-w214'), headline(common(benz).length ? common(benz) : mixed(benz), common(benz).length ? 'common' : 'mixed'),
    bars([...common(benz), ...mixed(benz)].slice(0, 3), benz.N) + refNote(benz), benz.N),
  card('price', 5, '한국 트림 · 공식 가격 (백만원)', '트림별 가격과<br>후기 출처는 링크에서', `${ladder()}<p class="cta">${siteUrl ? esc(siteUrl) : 'carlens 보러 가기 → [행사 후 링크]'}</p>`, sourcesTotal),
];
// D-70~D-72: one extra card from checked YouTube rows only, and only when there are at least two of them.
// Wording is generated from channel name + item label + stance; summaries are not copied onto the card.
const expert = commentList(path.dirname(dataDir));
if (!rehearsal && expert.length >= 2) {
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const obj = (w) => { const ch = [...w].reverse().find((c) => c >= '가' && c <= '힣'); return w + (ch && (ch.charCodeAt(0) - 0xac00) % 28 ? '을' : '를'); };
  const lines = expert.slice().sort((a, b) => a.source_author.localeCompare(b.source_author, 'ko')).slice(0, 4).map((r) => `<div class="ex">
      <b>${esc(r.source_author)}</b> <span class="dom">${esc(host(r.source_url))}</span>
      <p>${esc(topic(r.source_author))} ${esc(obj(label(r.dimension)))} ${r.stance === 'positive' ? '좋게 봤어요' : '아쉽게 봤어요'} <span class="v ${r.stance === 'positive' ? 'p' : 'n'}">${r.stance === 'positive' ? '좋다' : '아쉽다'} 1표</span></p></div>`).join('');
  cards.push(card('expert', 6, '전문가는 이렇게 봤어요', '영상 리뷰어가<br>짚은 포인트', `${lines}<p class="note">문장은 재서술이며 원문은 각 채널 영상에서 확인할 수 있어요.</p>`,
    new Set(expert.map((r) => r.source_url)).size, true));
}
const total = cards.length;

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>carlens 카드뉴스</title><style>
body{margin:0;background:#0f1218;font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}
.card{width:1080px;height:1350px;box-sizing:border-box;padding:84px 80px;background:#141922;color:#eef1f6;position:relative;display:flex;flex-direction:column}
.badge{align-self:flex-start;font-size:26px;color:#cfd6e4;border:2px dashed #6b7690;border-radius:99px;padding:6px 22px;margin-bottom:30px}
.kicker{font-size:30px;color:#4cc38a;margin:0 0 20px}.card[data-card="bmw-mixed"] .kicker{color:#f2b84b}
h1{font-size:76px;line-height:1.25;margin:0 0 36px;letter-spacing:-1px;word-break:keep-all}
.lead{font-size:34px;color:#a3adbf;line-height:1.5;margin:0}
.ph{margin-top:60px;height:420px;border:2px dashed #3b4660;border-radius:22px;display:flex;align-items:center;justify-content:center;color:#a3adbf;font-size:28px;padding:0 40px;text-align:center}
.dim{margin:0 0 40px}.dh{display:flex;justify-content:space-between;font-size:30px;margin-bottom:14px}.dh span{color:#a3adbf;font-size:26px}
.split{display:flex;height:22px;border-radius:99px;overflow:hidden;background:#232b3a}.split .p{background:#199e70}.split .n{background:#c98500}
.note{font-size:28px;color:#a3adbf;line-height:1.5;margin:10px 0 0;word-break:keep-all}
.ladder{margin:6px 0 10px}.lrow{display:flex;align-items:center;gap:16px;margin:0 0 16px}.ln{width:300px;text-align:right;font-size:24px;color:#cfd6e4}
.lb{height:26px;border-radius:6px;display:block}.lb.bmw{background:#3987e5}.lb.benz{background:repeating-linear-gradient(45deg,#d95926 0 8px,#7a2a0d 8px 12px)}
.lv{font-size:24px;color:#eef1f6}.gap{height:22px}
.ex{border:2px solid #2a3140;border-radius:18px;padding:20px 24px;margin:0 0 18px}.ex b{font-size:30px}.ex .dom{font-size:22px;color:#a3adbf;margin-left:8px}.ex p{font-size:28px;margin:8px 0 0;color:#cfd6e4}
.v{font-size:22px;border:2px solid;border-radius:8px;padding:0 8px;margin-left:8px}.v.p{color:#199e70}.v.n{color:#c98500}
.cta{margin-top:auto;margin-bottom:40px;background:#4cc38a;color:#06130d;font-weight:800;font-size:34px;text-align:center;border-radius:18px;padding:26px}
footer{position:absolute;left:80px;right:80px;bottom:60px;display:flex;justify-content:space-between;color:#a3adbf;font-size:24px}
</style></head><body>${cards.map((c) => c.replace('__TOTAL__', String(total))).join('\n')}</body></html>`;

mkdirSync(outDir, { recursive: true });
// r15: old card PNGs are removed first so a rehearsal run never sits next to stale DO-NOT-PUBLISH files
for (const f of ['cardnews.html', ...readdirSync(outDir).filter((n) => /^cardnews-.*\.png$/.test(n))]) rmSync(path.join(outDir, f), { force: true });
const htmlPath = path.join(outDir, 'cardnews.html');
writeFileSync(htmlPath, html);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const files = [];
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.goto(pathToFileURL(htmlPath).href);
  const ids = await page.$$eval('[data-card]', (els) => els.map((e) => e.getAttribute('data-card')));
  for (const [i, id] of ids.entries()) {
    const file = path.join(outDir, `cardnews-${i + 1}-${id}${verified ? '' : '-DO-NOT-PUBLISH'}.png`);
    await page.locator(`[data-card="${id}"]`).screenshot({ path: file });
    files.push(file);
  }
} finally {
  await browser.close();
}
console.log(`build-cardnews: ${files.length} PNG (1080x1350) -> ${path.relative(process.cwd(), outDir)}${verified ? '' : ` · ${BADGE} (reviews.draft.json, 공개 금지)`}`);
files.forEach((f) => console.log(`  ${path.basename(f)}`));
console.log(`  source: ${rehearsal ? '리허설 모드(D-75): 후기 없음, 공식 가격표만' : verified ? `reviews.json human_checked ${rows.length}행` : `reviews.draft.json ${rows.length}행 (human_checked 전)`} · 링크: ${siteUrl ? 'CARLENS_URL' : '[행사 후 링크] 자리표시자'}`);

const audit = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'audit-url.mjs'), htmlPath, '--cardnews', '--data', dataDir, '--out', path.join(outDir, 'audit')], { cwd: ROOT, encoding: 'utf8' });
process.stdout.write(audit.stdout || '');
if (audit.status !== 0) fail(`audit-url --cardnews reported FAIL (exit ${audit.status}); do not share these cards`);
