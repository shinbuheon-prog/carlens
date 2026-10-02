// Black-box audit of a page built from the prompt pack (D-52). Does not depend on the reference DOM.
// Usage: node scripts/audit-url.mjs <URL | local HTML path> [--out <dir>] [--data <dir>]
//   --out   report folder (default: audit-out/). Writes audit-report.md and audit-<width>.png.
//   --data  data folder (default: data/). Reads cars.json, trims_preview.json, reviews.json,
//           audit_allowed_hosts.json, audit_rules.json. Tests point this at a FIXTURE copy.
//   env AUDIT_OFFLINE=1: abort every http(s) request after recording it (used by tests).
//   env AUDIT_ALLOW_EMAIL: the event contact address (D-42) that may appear; reported masked only.
//   --cardnews  audit a card-news page (build-cardnews.mjs) at 1080px: per-card badge and source count,
//               forbidden words, addresses, external requests (any = FAIL) and external images only.
// Checks run at widths 1280, 768, 375. Exit code 1 when any check is FAIL; WARN is for the user to review.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { findEmails, mask } from './lib/secrets.mjs';
import { QUOTE_MARKS } from './lib/reviews.mjs';
import { REHEARSAL_NOTICE, detectMode, modeArg } from './lib/mode.mjs';
import { commentList } from './lib/comments.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CARDNEWS = process.argv.includes('--cardnews');
const WIDTHS = CARDNEWS ? [1080] : [1280, 768, 375];
// Hosts that mean a video player loaded before any click (D-55). Any of these on first load is a FAIL.
const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com|youtu\.be)$/i;
const SAMPLE_FLAG = '예시 · 원문 대조 전';

function usage(msg) {
  console.error(`audit-url: ${msg}\nusage: node scripts/audit-url.mjs <URL | local HTML path> [--out <dir>] [--data <dir>]`);
  process.exit(2);
}

function opt(args, name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) usage(`${name} needs a value`);
  return v;
}

const args = process.argv.slice(2);
const target = args.find((a, i) => !a.startsWith('--') && !['--out', '--data', '--mode'].includes(args[i - 1]));
if (!target) usage('missing URL or path');
const outDir = path.resolve(opt(args, '--out', 'audit-out'));
const dataDir = path.resolve(opt(args, '--data', path.join(ROOT, 'data')));

let url;
let localFile = null;
if (/^https?:\/\//i.test(target)) url = target;
else {
  localFile = path.resolve(target);
  if (!existsSync(localFile)) usage(`file not found: ${localFile}`);
  url = pathToFileURL(localFile).href;
}

const readJson = (f) => JSON.parse(readFileSync(path.join(dataDir, f), 'utf8'));
const cars = readJson('cars.json').cars;
const trims = readJson('trims_preview.json').trims;
const reviews = readJson('reviews.json');
const allowedHosts = readJson('audit_allowed_hosts.json').hosts.map((h) => h.host);
const rules = readJson('audit_rules.json');
const images = (() => { try { return readJson('images.json'); } catch { return []; } })();
// D-70~D-72: checked YouTube rows are the only source of expert cards; unchecked summaries must never show (D-50)
const draftRows = (() => { try { return readJson('reviews.draft.json'); } catch { return []; } })();
// D-77: summary_tool per comment row, joined the same way the page does (verified_sources entries first)
const expertTools = (() => { try { return commentList(path.dirname(dataDir)); } catch { return []; } })();
// D-74: affiliation disclosure (single source: data/disclosure.json)
const disclosure = (() => { try { return readJson('disclosure.json'); } catch { return null; } })();
const expertRows = (Array.isArray(reviews) ? reviews : []).filter((r) => r && r.human_checked === true && r.source_type === 'youtube');
const checkedSummaries = new Set((Array.isArray(reviews) ? reviews : []).filter((r) => r && r.human_checked === true).map((r) => r.claim_summary_ko));
const uncheckedSummaries = [...new Set([...(Array.isArray(reviews) ? reviews : []), ...(Array.isArray(draftRows) ? draftRows : [])]
  .filter((r) => r && r.human_checked !== true && typeof r.claim_summary_ko === 'string' && r.claim_summary_ko.length >= 8 && !checkedSummaries.has(r.claim_summary_ko))
  .map((r) => r.claim_summary_ko))];
const checkedReviews = Array.isArray(reviews) ? reviews.filter((r) => r && r.human_checked === true).length : 0;
// D-75: same mode rule as the page and the build scripts; --mode rehearsal|normal overrides the automatic choice
let MODE;
try { MODE = detectMode(dataDir, modeArg(args)).mode; } catch (e) { usage(e.message); }
// anything that depends on reviews; in rehearsal mode none of it may be on the page (no false pass)
const REVIEW_LEAKS = [[/예시 · 원문 대조 전/, '예시 배지'], [/샘플/, '샘플 표기'], [/출처 \d+개 중 \d+개/, '후기 수치'], [/(좋다|아쉽다) \d/, '후기 수치'],
  [/전문가는 이렇게 봤어요/, '전문가 코멘트'], [/국가별 시선/, '국가별 시선'], [/근거 경로/, '근거 패널'], [/사람들이 좋아한 것|갈린 것/, '후기 요약 칸'], [/국내 \d+ · 해외 \d+/, '출처 국가 수치']];
const pageHost = localFile ? '' : new URL(url).hostname;
// The one event contact address (D-42) the user put in on purpose, e.g. by build-backup.mjs.
// Read from the environment so it never appears on a command line; every other address still fails G1.
const allowEmail = (process.env.AUDIT_ALLOW_EMAIL || '').trim().toLowerCase();

const hostAllowed = (h) => h === pageHost || allowedHosts.some((a) => (a.startsWith('.') ? h === a.slice(1) || h.endsWith(a) : h === a));

// Runs in the page. Reads only visible text and generic element roles, never reference-specific selectors.
function inspect({ trimNames }) {
  const norm = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  function prices(text) {
    const out = [];
    let s = text;
    s = s.replace(/(\d+)\s*억\s*(?:(\d{1,3}(?:,\d{3})+|\d+)\s*만)?\s*(원)?/g, (m, a, b, won) => {
      if (!b && !won) return m; // "1억 미만" style bands are not prices
      out.push(Number(a) * 1e8 + (b ? Number(b.replace(/,/g, '')) * 1e4 : 0));
      return ' ';
    });
    s = s.replace(/(\d{1,3}(?:,\d{3})+|\d+)\s*만\s*원/g, (m, a) => { out.push(Number(a.replace(/,/g, '')) * 1e4); return ' '; });
    s = s.replace(/\d{1,3}(?:,\d{3}){2,}/g, (m) => { out.push(Number(m.replace(/,/g, ''))); return ' '; });
    s = s.replace(/(\d{7,})\s*원/g, (m, a) => { out.push(Number(a)); return ' '; });
    return out;
  }
  const byLength = [...trimNames].sort((a, b) => b.length - a.length);
  function namesIn(text) {
    let t = text;
    const found = new Set();
    for (const n of byLength) if (t.includes(n)) { found.add(n); t = t.split(n).join(' '); }
    return found;
  }
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const bodyText = norm(document.body ? document.body.innerText : '');
  const all = [...document.body.querySelectorAll('*')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName));

  // Nearest ancestor that shows a price while still holding only this one trim name (a row or a card).
  const assoc = {};
  for (const name of trimNames) {
    assoc[name] = [];
    for (const el of all) {
      if (!visible(el) || norm(el.innerText) !== name) continue;
      if ([...el.children].some((c) => norm(c.innerText) === name)) continue; // keep the innermost element
      let a = el.parentElement;
      for (let depth = 0; a && a !== document.body && depth < 8; depth++, a = a.parentElement) {
        const t = norm(a.innerText);
        if (namesIn(t).size > 1) break;
        const p = prices(t);
        if (p.length) { assoc[name].push(p); break; }
      }
    }
  }

  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [tabindex]';
  const interactive = [...document.querySelectorAll(sel)].filter((el) => visible(el) && !el.disabled && el.tabIndex >= 0);
  const small = interactive.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); })
    .map((el) => `${el.tagName.toLowerCase()} "${norm(el.innerText || el.getAttribute('aria-label') || el.getAttribute('type') || '').slice(0, 24)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
  const imgs = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src') || '').filter(Boolean);
  // visible images with the text around them (credit line), for D-54 author/license checks
  const shownImgs = [...document.querySelectorAll('img')].filter((i) => visible(i)).map((i) => {
    let a = i.parentElement; let near = '';
    for (let d = 0; a && d < 4; d++, a = a.parentElement) { near = norm(a.innerText); if (near.length > 8) break; }
    // r11: a card may carry only a "사진 출처" link (credit in the detail panel); collect it from the card
    let links = [];
    for (let b = i.parentElement, d = 0; b && d < 4; d++, b = b.parentElement) {   // card-sized only
      const src = [...b.querySelectorAll('a[href]')].filter((x) => /사진 출처/.test(x.textContent || ''));
      if (src.length) { links = src.map((x) => x.getAttribute('href')); break; }
    }
    return { src: i.getAttribute('src') || '', near, links };
  });
  const cards = [...document.querySelectorAll('[data-card]')].map((c) => ({ id: c.getAttribute('data-card'), verified: c.getAttribute('data-verified') === 'true', text: norm(c.innerText) }));
  const metaRobots = [...document.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i]')].map((m) => m.getAttribute('content') || '');
  const desc = document.querySelector('meta[name="description" i]');
  return {
    bodyText,
    textPrices: prices(bodyText),
    assoc,
    lang: document.documentElement.getAttribute('lang'),
    title: norm(document.title),
    description: desc ? norm(desc.getAttribute('content')) : '',
    metaRobots,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    buttons: document.querySelectorAll('button, [role=button]').length,
    links: document.querySelectorAll('a[href]').length,
    interactiveCount: interactive.length,
    firstInteractive: interactive.length ? interactive.sort((x, y) => (y.tabIndex > 0) - (x.tabIndex > 0))[0].outerHTML.slice(0, 80) : null,
    small,
    imgs,
    shownImgs,
    cards,
    mailtos: [...document.querySelectorAll('a[href^="mailto:" i]')].map((a) => a.getAttribute('href')),
  };
}

// r11: card text of each coming_soon model (the largest element naming only that model and "준비중").
function comingSoonCards({ models, all }) {
  const norm = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const out = {};
  const els = [...document.body.querySelectorAll('*')].filter((e) => e.getClientRects().length && !['SCRIPT', 'STYLE'].includes(e.tagName));
  for (const m of models) {
    let best = '';
    for (const e of els) {
      const t = norm(e.innerText);
      if (t.length > 400 || !t.includes(m) || !t.includes('준비중')) continue;
      if (all.some((o) => o !== m && !m.includes(o) && t.includes(o))) continue;
      if (t.length > best.length) best = t;
    }
    out[m] = best;
  }
  return out;
}
// r11: text drawn over a photo must be light, with a gradient or translucent backing (contrast on any photo).
function overlayText() {
  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const imgs = [...document.querySelectorAll('img')].filter(visible).map((i) => i.getBoundingClientRect()).filter((r) => r.width > 40);
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g); if (!m) return 0; const [r, g, b] = m.slice(0, 3).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  const backed = (e) => {
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      const st = getComputedStyle(a);
      if (/gradient/.test(st.backgroundImage)) return true;
      const m = st.backgroundColor.match(/rgba?\(([^)]+)\)/);
      if (m) { const v = m[1].split(',').map(Number); if (v.length === 4 ? v[3] >= 0.4 : true) { if (a.tagName !== 'BODY' && a.querySelector('img') === null) return true; } }
    }
    // a gradient sibling layer drawn over the photo also counts
    return [...(e.parentElement ? e.parentElement.children : [])].some((x) => /gradient/.test(getComputedStyle(x).backgroundImage));
  };
  const bad = [];
  let n = 0;
  for (const e of document.body.querySelectorAll('*')) {
    if (!visible(e) || e.closest('figcaption') || e.tagName === 'IMG') continue;
    const own = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
    if (!own) continue;
    const r = e.getBoundingClientRect();
    if (!imgs.some((i) => overlap(i, r))) continue;
    n++;
    const st = getComputedStyle(e);
    if (lum(st.color) < 0.85 || !backed(e)) bad.push(`${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 16)}"`);
  }
  return { n, bad };
}

const fmt = (n) => n.toLocaleString('ko-KR');

function forbiddenHits(r) {
  let scrub = `${r.title} ${r.bodyText}`;
  for (const p of rules.allowed_phrases.phrases) scrub = scrub.split(p.phrase).join(' ');
  return rules.forbidden_words.words.filter((w) => scrub.includes(w));
}
function externalImages(r) {
  return r.imgs.filter((s) => {
    if (!/^(https?:)?\/\//i.test(s)) return false;
    try { return new URL(s, url).hostname !== pageHost || !pageHost; } catch { return true; }
  });
}

// D-57: card news pages. Every card shows its source count, and the badge until it is built from checked rows.
function evaluateCardnews(r, ctx) {
  const rows = [];
  const add = (group, check, status, detail = '') => rows.push({ group, check, status, detail });
  add('레이아웃', '페이지 로드', ctx.loadError ? 'FAIL' : 'PASS', ctx.loadError || 'file');
  add('레이아웃', '콘솔 에러 0건', ctx.consoleErrors.length ? 'FAIL' : 'PASS', ctx.consoleErrors.slice(0, 3).join(' | '));
  add('카드뉴스', '카드 있음', r.cards.length ? 'PASS' : 'FAIL', `${r.cards.length}장`);
  const noBadge = r.cards.filter((c) => !c.verified && !c.text.includes(SAMPLE_FLAG)).map((c) => c.id);
  add('카드뉴스', `"${SAMPLE_FLAG}" 배지 (확인 전 카드)`, noBadge.length ? 'FAIL' : 'PASS', noBadge.length ? `배지 없음: ${noBadge.join(', ')}` : '');
  const noCount = r.cards.filter((c) => !/출처 \d+개/.test(c.text)).map((c) => c.id);
  add('카드뉴스', '출처 개수 표기', noCount.length ? 'FAIL' : 'PASS', noCount.length ? `없음: ${noCount.join(', ')}` : '');
  if (MODE === 'rehearsal') {
    const all = r.cards.map((c) => c.text).join(' | ');
    const leaks = [...new Set(REVIEW_LEAKS.filter(([re]) => re.test(all)).map(([, what]) => what))];
    add('카드뉴스', '리허설 모드 수치 없음 (D-75)', leaks.length ? 'FAIL' : 'PASS', leaks.length ? `리허설 모드인데 카드에 있음: ${leaks.join(', ')}` : '');
  }
  const hit = forbiddenHits(r);
  add('가드레일', '점수·순위·우승 표현 없음 (G9)', hit.length ? 'FAIL' : 'PASS', hit.length ? `발견: ${hit.join(', ')}` : '');
  const emails = findEmails(`${r.bodyText}\n${ctx.html}`);
  add('가드레일', '이메일 주소 없음 (G1)', emails.length ? 'FAIL' : 'PASS', emails.map(mask).join(', '));
  add('가드레일', '외부 요청 0건', ctx.externalHosts.length ? 'FAIL' : 'PASS', ctx.externalHosts.join(', '));
  const ext = externalImages(r);
  add('가드레일', '외부 이미지 없음 (D-48)', ext.length ? 'FAIL' : 'PASS', ext.slice(0, 3).join(', '));
  add('가드레일', '이미지 작성자·라이선스 (D-54)', ...imageCredit(r));
  return rows;
}

// D-54: every visible photo carries author and license; a photo not yet checked by a person is never shown.
function imageCredit(r) {
  const base = (u) => (u || '').split('#')[0].split('?')[0].split('/').pop();
  const problems = [];
  for (const im of r.shownImgs) {
    const byFile = images.find((row) => row.image_url && !/^data:/i.test(row.image_url) && base(row.image_url) === base(im.src));
    const byCredit = images.find((row) => row.author && row.license && im.near.includes(row.author) && im.near.includes(row.license));
    const row = byFile || byCredit;
    const linkedRow = images.find((x) => (im.links || []).includes(x.source_page_url));
    if (!row) { if (!/사진:/.test(im.near) && !linkedRow) problems.push(`출처 표기 없는 이미지 ${im.src.slice(0, 40)}`); continue; }
    const credited = im.near.includes(row.author) && im.near.includes(row.license);
    const linked = (im.links || []).some((h) => images.some((x) => x.source_page_url === h && x.car_slug === row.car_slug));
    if (!credited && !linked) problems.push(`${base(row.image_url)}: 작성자·라이선스 표기 또는 "사진 출처" 링크 없음`);
  }
  return [problems.length ? 'FAIL' : 'PASS', problems.slice(0, 3).join('; ') || `표시된 사진 ${r.shownImgs.length}장`];
}
function uncheckedShown(r) {
  const base = (u) => (u || '').split('#')[0].split('?')[0].split('/').pop();
  return images.filter((row) => (row.human_checked !== true || row.rejected) && row.image_url && !/^data:/i.test(row.image_url))
    .filter((row) => r.shownImgs.some((im) => base(im.src) === base(row.image_url))).map((row) => base(row.image_url));
}

function evaluate(r, ctx) {
  if (CARDNEWS) return evaluateCardnews(r, ctx);
  const rows = [];
  const add = (group, check, status, detail = '') => rows.push({ group, check, status, detail });
  const text = r.bodyText;

  // layout
  add('레이아웃', '페이지 로드', ctx.loadError ? 'FAIL' : 'PASS', ctx.loadError || (ctx.status ? `HTTP ${ctx.status}` : 'file'));
  add('레이아웃', '가로 스크롤 없음', r.scrollWidth <= r.innerWidth ? 'PASS' : 'FAIL', `scrollWidth ${r.scrollWidth} / innerWidth ${r.innerWidth}`);
  add('레이아웃', '콘솔 에러 0건', ctx.consoleErrors.length ? 'FAIL' : 'PASS', ctx.consoleErrors.slice(0, 3).join(' | '));

  // meta
  add('메타', '<html lang="ko">', r.lang === 'ko' ? 'PASS' : 'FAIL', `lang=${JSON.stringify(r.lang)}`);
  add('메타', 'title', r.title ? 'PASS' : 'FAIL', r.title.slice(0, 40));
  add('메타', 'description', r.description ? 'PASS' : 'FAIL', r.description ? `${[...r.description].length}자` : '없음');
  const noindex = r.metaRobots.some((c) => /noindex/i.test(c)) || /noindex/i.test(ctx.xRobots || '');
  add('메타', 'robots noindex (G8)', noindex ? 'PASS' : 'FAIL', noindex ? '' : 'noindex 없음 — Lovable 설정에서 noindex 필요');

  // content
  const missingModels = cars.map((c) => c.model).filter((m) => !text.includes(m));
  add('콘텐츠', `차종 이름 ${cars.length}개`, missingModels.length ? 'FAIL' : 'PASS', missingModels.length ? `없음: ${missingModels.join(', ')}` : '');
  // r12 (D-66): trims of consensus_ready cars must be on the page; other cars' trims are checked only where shown
  const required = (slug) => (cars.find((c) => c.slug === slug) || {}).status === 'consensus_ready';
  const missingTrims = trims.filter((t) => required(t.car_slug)).map((t) => t.trim_name).filter((n) => !text.includes(n));
  const perCar = cars.filter((c) => c.status === 'consensus_ready' && trims.some((t) => t.car_slug === c.slug))
    .map((c) => `${c.model} ${trims.filter((t) => t.car_slug === c.slug).length}`).join(' · ');
  add('콘텐츠', `트림 이름 (${perCar})`, missingTrims.length ? 'FAIL' : 'PASS', missingTrims.length ? `없음: ${missingTrims.join(', ')}` : '');
  for (const car of cars) {
    const rowsOf = trims.filter((t) => t.car_slug === car.slug);
    if (!rowsOf.length) continue;
    const problems = [];
    let vatNeeded = false;
    for (const t of rowsOf) {
      const shown = r.assoc[t.trim_name] || [];
      if (t.price_krw == null) {
        const nums = shown.flat();
        if (nums.length) problems.push(`${t.trim_name}: 데이터는 빈 값인데 ${fmt(nums[0])}원 표시`);
        continue;
      }
      if (/VAT 여부 미확인/.test(t.price_source_note || '') && (required(car.slug) || shown.length)) vatNeeded = true;
      if (shown.length) {
        const bad = shown.find((p) => !p.includes(t.price_krw));
        if (bad) problems.push(`${t.trim_name}: ${fmt(t.price_krw)}원이어야 하는데 ${bad.map(fmt).join('/')}원 표시`);
      } else if (required(car.slug) && !r.textPrices.includes(t.price_krw)) {
        problems.push(`${t.trim_name}: ${fmt(t.price_krw)}원(쉼표 또는 만원 형식)이 화면에 없음`);
      }
    }
    if (vatNeeded && !rules.vat_unconfirmed_markers.words.some((w) => text.includes(w))) {
      problems.push(`"${rules.vat_unconfirmed_markers.words[0]}" 표기 없음(D-41)`);
    }
    const nullCount = rowsOf.filter((t) => t.price_krw == null).length;
    const basis = nullCount === rowsOf.length ? '데이터 빈 값 → 숫자 가격 금지(D-35/D-41)'
      : `${rowsOf.length - nullCount}개 가격 대조${required(car.slug) ? '' : ', 화면에 보일 때만'}`;
    add('콘텐츠', `가격: ${car.model} (${basis})`, problems.length ? 'FAIL' : 'PASS', problems.slice(0, 4).join('; ') + (problems.length > 4 ? ` 외 ${problems.length - 4}건` : ''));
  }

  // guardrails
  const hitWords = forbiddenHits(r);
  add('가드레일', '점수·순위·우승 표현 없음 (G9)', hitWords.length ? 'FAIL' : 'PASS', hitWords.length ? `발견: ${hitWords.join(', ')}` : '');
  const found = findEmails(`${text}\n${ctx.html}\n${ctx.rawHtml}`);
  const emails = found.filter((e) => e.toLowerCase() !== allowEmail);
  const allowNote = found.length > emails.length ? `행사 주소(AUDIT_ALLOW_EMAIL, D-42) ${mask(allowEmail)} 허용` : '';
  add('가드레일', '이메일 주소 없음 (G1)', emails.length ? 'FAIL' : 'PASS',
    [emails.length ? `${emails.length}건: ${emails.map(mask).join(', ')}` : '', allowNote].filter(Boolean).join(' / '));
  add('가드레일', 'mailto 링크 (D-42)', r.mailtos.length ? 'WARN' : 'PASS',
    r.mailtos.length ? `${r.mailtos.length}개 — 문의 주소를 사용자가 확인: ${[...new Set(r.mailtos.map((m) => m.slice(7).split('?')[0]))].map((a) => (findEmails(a).length ? mask(a) : a)).join(', ')}` : '');
  const extImgs = externalImages(r);
  add('가드레일', '외부 이미지 없음 (D-48)', extImgs.length ? 'FAIL' : 'PASS', extImgs.slice(0, 3).join(', '));
  add('가드레일', '이미지 작성자·라이선스 (D-54)', ...imageCredit(r));
  const unchecked = uncheckedShown(r);
  add('가드레일', '미확인 이미지 노출 없음 (D-54)', unchecked.length ? 'FAIL' : 'PASS', unchecked.length ? `human_checked 전: ${unchecked.join(', ')}` : '');
  const lateHosts = ctx.scrollHosts.filter((h) => !ctx.externalHosts.includes(h));
  add('가드레일', '구경 띠·스크롤 후 외부 요청 0 (r11)', lateHosts.length ? 'FAIL' : 'PASS', lateHosts.length ? lateHosts.join(', ') : '가로·세로 끝까지 스크롤 후 추가 요청 없음');
  const csProblems = [];
  for (const [model, t] of Object.entries(ctx.comingSoon || {})) {
    if (!t) continue;
    let rest = t;
    for (const m of [...cars.map((c) => c.model)].sort((a, b) => b.length - a.length)) rest = rest.split(m).join(' ');
    const digits = rest.match(/\d[\d,.]*/g);
    const words = ['좋다', '아쉽다', '만족', '최고', '인기', '추천', '별로', '훌륭'].filter((w) => rest.includes(w));
    if (digits) csProblems.push(`${model}: 숫자 ${digits.slice(0, 3).join(', ')}`);
    if (words.length) csProblems.push(`${model}: 평가 문구 ${words.join(', ')}`);
  }
  const csFound = Object.values(ctx.comingSoon || {}).filter(Boolean).length;
  add('콘텐츠', '준비중 카드에 숫자·평가 문구 없음 (r11)', csProblems.length ? 'FAIL' : 'PASS', csProblems.slice(0, 3).join('; ') || `준비중 카드 ${csFound}개 확인`);
  add('상호작용', '저장소 차단 시 동작 (r11)', ctx.storage.ok ? 'PASS' : 'FAIL', ctx.storage.detail);
  const ex = ctx.expert;
  if (ex.skipped) {
    add('가드레일', '전문가 코멘트 카드 (D-70~D-72)', 'WARN', ex.skipped);
  } else {
    add('가드레일', '전문가 코멘트 출처 링크 (D-70)', ex.missingLinks.length ? 'FAIL' : 'PASS', ex.missingLinks.slice(0, 3).join('; ') || `열어 본 상세 ${ex.opened}개`);
    add('가드레일', '전문가 코멘트 따옴표 인용 없음 (D-70)', ex.quotes.length ? 'FAIL' : 'PASS', ex.quotes.slice(0, 2).join('; '));
    add('가드레일', '미확인 후기 행 노출 없음 (D-50)', ex.unchecked.length ? 'FAIL' : 'PASS', ex.unchecked.length ? `${ex.unchecked.length}건: ${ex.unchecked[0].slice(0, 30)}…` : '');
    add('표기', '전문가 카드 순서 고정 (D-71)', ex.order.length ? 'FAIL' : 'PASS', ex.order.slice(0, 2).join('; '));
    add('표기', '전문가 카드 요약 표기 (D-73, D-77)', ex.noLabel.length ? 'FAIL' : 'PASS', ex.noLabel.join('; '));
    add('표기', '확인된 영상 후기 없을 때 섹션 숨김 (D-72)', ex.emptyShown.length ? 'FAIL' : 'PASS', ex.emptyShown.join(', ') || '');
  }
  const ov = ctx.overlay;
  add('표기', '사진 위 글자 대비 (라이트/다크)', ov.bad.length ? 'WARN' : 'PASS', ov.n ? (ov.bad.length ? ov.bad.slice(0, 3).join(', ') : `사진 위 글자 ${ov.n}곳`) : '사진 위 글자 없음');
  const videoHosts = ctx.externalHosts.filter((h) => VIDEO_HOSTS.test(h));
  add('가드레일', '영상 클릭 전 외부 요청 없음 (D-55)', videoHosts.length ? 'FAIL' : 'PASS', videoHosts.join(', '));
  const unknown = ctx.externalHosts.filter((h) => !hostAllowed(h));
  add('가드레일', '첫 로드 외부 요청 호스트', unknown.length ? 'WARN' : 'PASS',
    `${ctx.externalHosts.length ? ctx.externalHosts.join(', ') : '0건'}${unknown.length ? ` / 허용 목록 밖: ${unknown.join(', ')}` : ''}`);

  // labels
  // D-74: the disclosure line must be on the page, with no promotional claim right next to it
  if (disclosure && disclosure.text) {
    const at = text.indexOf(disclosure.text);
    if (at < 0) add('표기', '관계 공개 문구 (D-74)', 'FAIL', '문구 없음 — data/disclosure.json의 text를 그대로 표시');
    else {
      const near = text.slice(Math.max(0, at - 60), at + disclosure.text.length + 60);
      const promo = (disclosure.promo_words || []).filter((w) => near.includes(w));
      add('표기', '관계 공개 문구 (D-74)', promo.length ? 'FAIL' : disclosure.confirmed_by_user ? 'PASS' : 'WARN',
        promo.length ? `문구 주변 광고성 표현: ${promo.join(', ')}` : disclosure.confirmed_by_user ? '' : '문구 표시됨 · 사용자 최종 확정 전(confirmed_by_user:false)');
    }
  }
  // D-56/r10: no human-checked review yet -> the page must say so, and it is not publishable either way.
  // D-75: in rehearsal mode the review-dependent parts must be gone and one notice must be shown instead.
  const flagShown = text.includes(SAMPLE_FLAG);
  if (MODE === 'rehearsal') {
    add('표기', `확인된 후기 (공개 전 필수)`, 'WARN', checkedReviews ? `확인된 후기 ${checkedReviews}행이 있지만 리허설 모드로 검사(공개하지 않음)` : '후기 없음, 리허설 모드');
    const pages = [text, ...(ctx.expert ? ctx.expert.pages : [])].join(' | ');
    const leaks = [...new Set(REVIEW_LEAKS.filter(([re]) => re.test(pages)).map(([, what]) => what))];
    const notice = text.includes(REHEARSAL_NOTICE);
    add('표기', '리허설 모드 표시 (D-75)', leaks.length || !notice ? 'FAIL' : 'PASS',
      [leaks.length ? `리허설 모드인데 화면에 있음: ${leaks.join(', ')}` : '', notice ? '' : `안내 문구 없음: "${REHEARSAL_NOTICE}"`].filter(Boolean).join(' / ') || '후기 의존 구역 없음, 안내 1곳');
  } else {
    if (checkedReviews === 0) {
      add('표기', `확인된 후기 (공개 전 필수)`, 'FAIL', flagShown
        ? `"${SAMPLE_FLAG}" 표시 중 — 원문 대조 후(human_checked) 공개`
        : `확인된 후기 0건인데 "${SAMPLE_FLAG}" 배지도 없음`);
      const has = rules.sample_markers.words.filter((w) => text.includes(w));
      add('표기', '"샘플"/"예시" 표기 (후기 0건)', has.length ? 'PASS' : 'WARN', has.length ? '' : '데이터 없는 칸에 샘플 표기가 없음');
    } else {
      add('표기', `확인된 후기 (공개 전 필수)`, flagShown ? 'FAIL' : 'PASS',
        flagShown ? `"${SAMPLE_FLAG}" 배지가 남아 있음 (확인 전 차종 있음)` : `확인된 후기 ${checkedReviews}행`);
    }
  }
  const ad = rules.ad_markers.words.some((w) => text.includes(w));
  add('표기', '광고·제휴 표기', ad ? 'PASS' : 'WARN', ad ? '' : '"광고" 표기 없음');
  const consent = rules.consent_markers.words.some((w) => text.includes(w));
  add('표기', '개인정보 수집 동의 문구', consent ? 'PASS' : 'WARN', consent ? '' : '동의 문구 없음');
  const ph = rules.placeholders.words.filter((w) => text.includes(w));
  add('표기', '자리표시자 남음', ph.length ? 'WARN' : 'PASS', ph.length ? `${ph.join(', ')} — 공개 전 값 결정 필요` : '');

  // interaction
  add('상호작용', '버튼·링크 있음', r.buttons + r.links > 0 ? 'PASS' : 'FAIL', `button ${r.buttons} · link ${r.links}`);
  add('상호작용', 'Tab으로 첫 요소 도달', ctx.tab.status, ctx.tab.detail);
  add('상호작용', '터치 대상 44px 미만', r.small.length ? 'WARN' : 'PASS', r.small.length ? `${r.small.length}개: ${r.small.slice(0, 3).join(', ')}` : '');
  return rows;
}

async function auditWidth(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const hosts = new Set();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${String(e.message).slice(0, 160)}`));
  context.on('request', (req) => {
    try {
      const u = new URL(req.url());
      if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== pageHost) hosts.add(u.hostname);
    } catch { /* ignore */ }
  });
  // AUDIT_OFFLINE=1 (tests): requests are still recorded, then aborted, so nothing leaves the machine.
  if (process.env.AUDIT_OFFLINE === '1') {
    await context.route(/^https?:/, (route) => route.abort());
  }
  const ctx = { consoleErrors, externalHosts: [], loadError: null, status: null, xRobots: '', html: '', rawHtml: '', tab: {} };
  try {
    const resp = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    if (resp && !localFile) {
      ctx.status = resp.status();
      ctx.xRobots = resp.headers()['x-robots-tag'] || '';
      if (!resp.ok()) ctx.loadError = `HTTP ${resp.status()}`;
      ctx.rawHtml = await resp.text().catch(() => '');
    }
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  } catch (e) {
    ctx.loadError = String(e.message).split('\n')[0];
  }
  if (localFile) ctx.rawHtml = readFileSync(localFile, 'utf8');
  ctx.externalHosts = [...hosts].sort();
  ctx.html = await page.content().catch(() => '');
  const r = await page.evaluate(inspect, { trimNames: trims.map((t) => t.trim_name) }).catch((e) => {
    ctx.loadError ||= `inspect failed: ${e.message}`;
    return null;
  });
  ctx.scrollHosts = ctx.externalHosts;
  ctx.comingSoon = {};
  ctx.overlay = { n: 0, bad: [] };
  ctx.storage = { ok: true, detail: '' };
  if (!CARDNEWS && r) {
    // scroll every horizontal strip and the page to the end, then look for late (lazy) requests
    await page.evaluate(async () => {
      for (const e of document.querySelectorAll('*')) {
        const st = getComputedStyle(e);
        if (e.scrollWidth > e.clientWidth + 4 && /(auto|scroll)/.test(st.overflowX)) e.scrollLeft = e.scrollWidth;
      }
      window.scrollTo(0, document.documentElement.scrollHeight);
    }).catch(() => {});
    await page.waitForTimeout(800);
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    ctx.scrollHosts = [...hosts].sort();
    ctx.comingSoon = await page.evaluate(comingSoonCards, { models: cars.filter((c) => c.status === 'coming_soon').map((c) => c.model), all: cars.map((c) => c.model) }).catch(() => ({}));
    const light = await page.evaluate(overlayText).catch(() => ({ n: 0, bad: [] }));
    await page.emulateMedia({ colorScheme: 'dark' });
    const dark = await page.evaluate(overlayText).catch(() => ({ n: 0, bad: [] }));
    await page.emulateMedia({ colorScheme: 'light' });
    ctx.overlay = { n: Math.max(light.n, dark.n), bad: [...new Set([...light.bad.map((b) => `라이트 ${b}`), ...dark.bad.map((b) => `다크 ${b}`)])] };
    // same page with localStorage throwing: no page errors and the cars still render
    const blocked = await browser.newContext({ viewport: { width, height: 900 } });
    await blocked.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked'); } }); });
    if (process.env.AUDIT_OFFLINE === '1') await blocked.route(/^https?:/, (route) => route.abort());
    const bp = await blocked.newPage();
    const berr = [];
    bp.on('pageerror', (e) => berr.push(String(e.message).slice(0, 80)));
    try {
      await bp.goto(url, { waitUntil: 'load', timeout: 30000 });
      const shown = await bp.evaluate((ms) => ms.filter((m) => document.body.innerText.includes(m)).length, cars.map((c) => c.model));
      ctx.storage = berr.length ? { ok: false, detail: `pageerror: ${berr[0]}` }
        : shown === cars.length ? { ok: true, detail: `localStorage 차단에서도 차종 ${shown}개 표시, 오류 없음` }
          : { ok: false, detail: `차종 ${shown}/${cars.length}개만 표시` };
    } catch (e) {
      ctx.storage = { ok: false, detail: String(e.message).split('\n')[0] };
    }
    await blocked.close();
  }
  const shot = path.join(outDir, `audit-${width}.png`);
  const shotError = await page.screenshot({ path: shot, fullPage: true, timeout: 60000 }).then(() => null, (e) => String(e.message).split('\n')[0]);
  // Tab from the top of the page; the first keyboard stop should be the first visible interactive element.
  try {
    await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); });
    await page.keyboard.press('Tab');
    const got = await page.evaluate(() => {
      const el = document.activeElement;
      return el && el !== document.body ? el.outerHTML.slice(0, 80) : null;
    });
    if (!got) ctx.tab = { status: 'FAIL', detail: 'Tab을 눌러도 포커스가 가지 않음' };
    else if (r && got === r.firstInteractive) ctx.tab = { status: 'PASS', detail: got.slice(0, 50) };
    else ctx.tab = { status: 'WARN', detail: `첫 요소가 아닌 곳에 포커스: ${got.slice(0, 50)}` };
  } catch (e) {
    ctx.tab = { status: 'FAIL', detail: String(e.message).split('\n')[0] };
  }
  // after the Tab check, so opening panels does not move the first focus
  ctx.expert = { skipped: '', opened: 0, missingLinks: [], quotes: [], unchecked: [], order: [], emptyShown: [], noLabel: [], pages: [] };
  if (!CARDNEWS && r) {
    // open each consensus_ready car's detail (a control labelled "<model> … 자세히 보기") and read the expert section
    const ready = cars.filter((c) => c.status === 'consensus_ready');
    for (const car of ready) {
      const opener = page.locator(`[aria-label*="${car.model}"][aria-label$="자세히 보기"]`).first();
      if (!(await opener.count().catch(() => 0))) continue;
      await opener.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(150);
      ctx.expert.opened++;
      const got = await page.evaluate(({ quoteSrc }) => {
        const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const quote = new RegExp(quoteSrc);
        const head = [...document.querySelectorAll('h1,h2,h3,h4,h5')].find((h) => norm(h.textContent) === '전문가는 이렇게 봤어요' && h.getClientRects().length);
        const sec = head ? head.nextElementSibling : null;
        const groups = sec ? [...new Set([...sec.querySelectorAll('[data-expert-card]')].map((c) => c.parentElement))]
          .map((p) => [...p.querySelectorAll(':scope > [data-expert-card]')].map((c) => c.getAttribute('data-channel'))) : [];
        const cardEls = sec ? [...sec.querySelectorAll('[data-expert-card]')] : [];
        // D-77: each card says how its summary was made — "AI 요약 · 사람이 확인 · <tool>" or "직접 정리"
        const labelled = (t) => /AI 요약 · 사람이 확인|직접 정리/.test(t);
        const noLabel = sec ? (cardEls.length ? cardEls.filter((c) => !labelled(c.innerText)).length : (labelled(sec.innerText) ? 0 : 1)) : 0;
        const toolCards = cardEls.map((c) => ({ ch: c.getAttribute('data-channel'), ai: c.innerText.includes('AI 요약 · 사람이 확인'), direct: c.innerText.includes('직접 정리') }));
        return { has: !!head, noLabel, toolCards, text: sec ? norm(sec.innerText) : '', hrefs: sec ? [...sec.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) : [],
          quote: sec ? quote.test(sec.innerText) : false, groups, page: norm(document.body.innerText) };
      }, { quoteSrc: QUOTE_MARKS.source });
      const mine = expertRows.filter((x) => x.car_slug === car.slug);
      if (!mine.length && got.has) ctx.expert.emptyShown.push(car.model);
      for (const row of mine) {
        if (!got.text.includes(row.source_author)) continue;
        const base = row.source_url.split('#')[0];
        if (!got.hrefs.some((h) => (h || '').split('&t=')[0].split('?t=')[0] === base || (h || '').startsWith(base))) ctx.expert.missingLinks.push(`${car.model} · ${row.source_author}: 영상 링크 없음`);
      }
      ctx.expert.pages.push(got.page);   // page text with this car's detail panel open (D-75 leak check)
      if (got.quote) ctx.expert.quotes.push(`${car.model}: 큰따옴표·꺾쇠 인용 부호`);
      if (got.has && got.noLabel) ctx.expert.noLabel.push(`${car.model}: 표기 없는 카드 ${got.noLabel}장`);
      // the label must match the data: summary_tool -> AI label, none -> 직접 정리
      for (const tc of got.toolCards || []) {
        const row = expertTools.find((x) => x.car_slug === car.slug && x.source_author === tc.ch);
        if (!row) continue;
        if (row.summary_tool && !tc.ai) ctx.expert.noLabel.push(`${car.model} · ${tc.ch}: 도구(${row.summary_tool})가 있는데 AI 요약 표기 없음`);
        if (!row.summary_tool && !tc.direct) ctx.expert.noLabel.push(`${car.model} · ${tc.ch}: 도구가 없는데 "직접 정리" 표기 없음`);
      }
      for (const sum of uncheckedSummaries) if (got.page.includes(sum)) ctx.expert.unchecked.push(sum);
      for (const g of got.groups) {
        const sorted = [...g].sort((a, b) => a.localeCompare(b, 'ko'));
        if (JSON.stringify(sorted) !== JSON.stringify(g)) ctx.expert.order.push(`${car.model}: ${g.join(' → ')}`);
      }
    }
    if (!ctx.expert.opened) ctx.expert.skipped = '상세 패널을 여는 컨트롤("… 자세히 보기")을 찾지 못해 검사하지 못함(미실행)';
    ctx.expert.unchecked = [...new Set(ctx.expert.unchecked)];
  }
  await context.close();
  const rows = r ? evaluate(r, ctx) : [{ group: '레이아웃', check: '페이지 로드', status: 'FAIL', detail: ctx.loadError }];
  rows.push({ group: '스크린샷', check: '전체 페이지 PNG 저장', status: shotError ? 'FAIL' : 'PASS', detail: shotError || path.basename(shot) });
  return { width, rows, externalHosts: ctx.externalHosts, shot };
}

function pad(s, n) {
  s = String(s);
  const w = [...s].reduce((acc, ch) => acc + (/[ᄀ-ᇿ　-鿿가-힯＀-￯]/.test(ch) ? 2 : 1), 0);
  return s + ' '.repeat(Math.max(0, n - w));
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
try {
  for (const w of WIDTHS) results.push(await auditWidth(browser, w));
} finally {
  await browser.close();
}

const keys = [];
for (const res of results) for (const row of res.rows) {
  const k = `${row.group}|${row.check}`;
  if (!keys.includes(k)) keys.push(k);
}
const cell = (res, k) => res.rows.find((x) => `${x.group}|${x.check}` === k) || { status: '-', detail: '' };
const all = results.flatMap((res) => res.rows.map((row) => ({ ...row, width: res.width })));
const fails = all.filter((x) => x.status === 'FAIL').length;
const warns = all.filter((x) => x.status === 'WARN').length;

console.log(`audit-url: ${localFile ? path.relative(process.cwd(), localFile) || localFile : url}`);
console.log(`data: ${path.relative(process.cwd(), dataDir) || '.'} · 확인된 후기 ${checkedReviews}행 · 모드 ${MODE}\n`);
console.log(`${pad('구분', 10)}${pad('항목', 60)}${WIDTHS.map((w) => pad(w, 7)).join('')}`);
for (const k of keys) {
  const [g, c] = k.split('|');
  console.log(`${pad(g, 10)}${pad(c, 60)}${results.map((res) => pad(cell(res, k).status, 7)).join('')}`);
}
console.log('\n세부 (FAIL·WARN)');
for (const x of all.filter((y) => y.status !== 'PASS')) console.log(`  [${x.status}] ${x.width} ${x.check}: ${x.detail}`);
console.log(`\n결과: FAIL ${fails} · WARN ${warns} · 보고서 ${path.join(outDir, 'audit-report.md')}`);

const md = [
  '# audit-url 보고서 (D-52)',
  '',
  `- 대상: \`${localFile ? path.relative(ROOT, localFile).replace(/\\/g, '/') : url}\``,
  `- 데이터: \`${path.relative(ROOT, dataDir).replace(/\\/g, '/') || 'data'}\` · 확인된 후기 ${checkedReviews}행 · 모드 ${MODE} (D-75)`,
  `- 결과: **FAIL ${fails} · WARN ${warns}** (FAIL 0건이어야 공개, WARN은 사용자가 확인)`,
  '',
  `| 구분 | 항목 | ${WIDTHS.join(' | ')} |`,
  `|---|---|${WIDTHS.map(() => '---').join('|')}|`,
  ...keys.map((k) => { const [g, c] = k.split('|'); return `| ${g} | ${c.replace(/\|/g, '\\|')} | ${results.map((res) => cell(res, k).status).join(' | ')} |`; }),
  '',
  '## FAIL·WARN 세부',
  '',
  ...(all.some((x) => x.status !== 'PASS')
    ? all.filter((x) => x.status !== 'PASS').map((x) => `- [${x.status}] ${x.width}px ${x.check}: ${x.detail.replace(/\|/g, '\\|')}`)
    : ['- 없음']),
  '',
  '## 첫 로드 외부 요청 호스트',
  '',
  ...results.map((res) => `- ${res.width}px: ${res.externalHosts.length ? res.externalHosts.join(', ') : '0건'}`),
  `- 허용 목록(data/audit_allowed_hosts.json): ${allowedHosts.join(', ')}`,
  '',
  '## 스크린샷',
  '',
  ...results.map((res) => `- ${path.basename(res.shot)}`),
  '',
];
writeFileSync(path.join(outDir, 'audit-report.md'), md.join('\n'));
process.exit(fails ? 1 : 0);
