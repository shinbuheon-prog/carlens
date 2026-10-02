// Build the Lovable paste bundle from lovable/first_prompt.md and the current data files (D-52 rehearsal).
// Usage: node scripts/build-lovable-bundle.mjs [--split] [--prompt <file>] [--data <dir>] [--out <dir>]
//   default: --prompt lovable/first_prompt.md --data data --out lovable/dist (git-ignored, never committed)
//   writes paste_bundle.md; with --split, paste_bundle.md keeps the prompt body + CARS and
//   paste_followups.md carries TRIMS, LABELS and REVIEWS as follow-up messages.
// REVIEWS: only human_checked:true rows. Mode (D-75) is written first: none checked -> MODE = rehearsal, REVIEWS = [].
// Aborts without writing when an email address or key-like string would end up in the bundle.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSecrets } from './lib/secrets.mjs';
import { commentList } from './lib/comments.mjs';
import { REHEARSAL_NOTICE, detectMode, modeArg } from './lib/mode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Split hint only. Lovable's actual prompt limit is not confirmed; this number is an arbitrary threshold.
const SPLIT_HINT_CHARS = 12000;

function fail(msg) { console.error(`build-lovable-bundle: ${msg}`); process.exit(1); }
function opt(args, name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`${name} needs a value`);
  return args[i + 1];
}

const args = process.argv.slice(2);
const split = args.includes('--split');
const promptFile = path.resolve(opt(args, '--prompt', path.join(ROOT, 'lovable', 'first_prompt.md')));
const dataDir = path.resolve(opt(args, '--data', path.join(ROOT, 'data')));
const outDir = path.resolve(opt(args, '--out', path.join(ROOT, 'lovable', 'dist')));
const readJson = (f) => JSON.parse(readFileSync(path.join(dataDir, f), 'utf8'));
// D-75: same mode rule as the page, audit-url, build-backup and build-cardnews
let MODE;
try { MODE = detectMode(dataDir, modeArg(args)).mode; } catch (e) { fail(e.message); }
const rehearsal = MODE === 'rehearsal';
const modeBlock = rehearsal
  ? `MODE = rehearsal\n리허설 모드(D-75): 후기에 의존하는 구역(합의 지도 수치, 샘플 배지, 전문가 코멘트, 근거 패널, 국가별 시선)은 만들지 말고 합의 지도 자리에 "${REHEARSAL_NOTICE}" 안내 한 곳만 둔다. 확인 안 된 후기·사진·샘플 수치는 넣지 않는다.`
  : 'MODE = normal\n확인된 후기만 쓴다(D-75). 확인 안 된 후기·사진·샘플 수치는 넣지 않는다.';

// (a) prompt body: the first ``` block of first_prompt.md, up to its embedded data (the "CARS =" line).
const promptSrc = readFileSync(promptFile, 'utf8').replace(/\r\n/g, '\n');
const fence = promptSrc.match(/```\n([\s\S]*?)\n```/);
if (!fence) fail(`no \`\`\` block in ${promptFile}`);
const body = fence[1].split(/\n(?=CARS =)/)[0].trimEnd();

// (b) data blocks. Same fields as first_prompt.md uses.
const CAR_FIELDS = ['slug', 'model', 'generation', 'body', 'body_status', 'fuel', 'fuel_status', 'price_band',
  'entry_trim', 'entry_price_krw', 'price_source_note', 'status'];
const TRIM_FIELDS = ['car_slug', 'trim_name', 'price_krw', 'fuel', 'drivetrain', 'price_source_note'];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));
const rowsJson = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`;

const cars = readJson('cars.json').cars.map((c) => pick(c, CAR_FIELDS));
const trims = readJson('trims_preview.json').trims.map((t) => pick(t, TRIM_FIELDS));
const labels = readJson('dimension_labels.json');
const reviewsAll = readJson('reviews.json');
if (!Array.isArray(reviewsAll)) fail('data/reviews.json must be a JSON array');
const reviews = rehearsal ? [] : reviewsAll.filter((r) => r && r.human_checked === true);

const block = (name, value) => `${name} =\n\`\`\`json\n${value}\n\`\`\``;
const carsBlock = block('CARS', rowsJson(cars));
const trimsBlock = block('TRIMS', rowsJson(trims));
const labelsBlock = block('LABELS', JSON.stringify(labels));
// r11 (D-63): next-car edges, hand-written; reasons are pasted as they are
const edges = (() => { try { return readJson('discovery_edges.json').edges || []; } catch { return []; } })();
const edgesBlock = block('EDGES', rowsJson(edges));
// r14 (D-70~D-74): checked expert comments and the disclosure line
const comments = rehearsal ? [] : commentList(path.dirname(dataDir));
const commentsBlock = comments.length ? block('COMMENTS', rowsJson(comments)) : 'COMMENTS = []\n확인된 영상 후기 없음. 상세 패널에는 "영상 후기 준비중"만 보인다(D-72).';
const disclosureText = (() => { try { return readJson('disclosure.json').text || ''; } catch { return ''; } })();
const disclosureBlock = block('DISCLOSURE', JSON.stringify({ text: disclosureText }));
// r15 (D-76): photos the user marked 사용 in the photo sheet. Rejected or unchecked rows never enter the bundle.
// The files themselves go to Lovable separately (scripts/build-lovable-assets.mjs -> dist/lovable-assets/).
const IMAGE_FIELDS = ['car_slug', 'image_url', 'license', 'license_url', 'author', 'source_page_url', 'changes'];
const imagesAll = (() => { try { return readJson('images.json'); } catch { return []; } })();
const images = (Array.isArray(imagesAll) ? imagesAll : []).filter((r) => r && r.human_checked === true && !r.rejected).map((r) => pick(r, IMAGE_FIELDS));
const imagesBlock = images.length
  ? block('IMAGES', rowsJson(images))
  : 'IMAGES = []\n확인된 사진 없음. 구경 띠 카드는 스펙 카드로 보인다(D-54, D-76).';
// (c) reviews
const reviewsBlock = reviews.length
  ? block('REVIEWS', rowsJson(reviews))
  : `REVIEWS = []\n리허설 모드: 확인된 후기 없음. 합의 지도 자리에는 "${REHEARSAL_NOTICE}" 안내만 둔다(D-75).`;

const count = (s) => [...s].length;
const summaryLine = `CARS ${cars.length}행 · TRIMS ${trims.length}행 · LABELS ${Object.keys(labels).length}개 · REVIEWS ${reviews.length}행`
  + `${reviewsAll.length !== reviews.length ? `(${rehearsal ? '리허설 모드라 제외' : `human_checked:false ${reviewsAll.length - reviews.length}행 제외`})` : ''}`
  + `${rehearsal ? ' (리허설 모드)' : ''}`
  + ` · EDGES ${edges.length}행 · IMAGES ${images.length}장`;

function doc(title, parts, extra) {
  const paste = parts.join('\n\n');
  const n = count(paste);
  const over = n > SPLIT_HINT_CHARS;
  const head = [
    `<!-- ${title} · scripts/build-lovable-bundle.mjs가 만든 파일. 커밋하지 않는다(lovable/dist/는 .gitignore). -->`,
    `# ${title}`,
    '',
    `- 글자 수: ${n.toLocaleString('ko-KR')}자 (붙여 넣을 부분, 분할 권장 기준(임의) ${SPLIT_HINT_CHARS.toLocaleString('ko-KR')}자${over ? ' 초과' : ' 이하'})`,
    `- 모드: ${MODE} (D-75)${rehearsal ? ' — 후기 의존 구역 없이 안내 한 곳' : ''}`,
    `- 데이터: ${summaryLine}`,
    ...(extra ? [`- ${extra}`] : []),
    '',
    '아래 선 다음부터 끝까지 그대로 붙여 넣는다.',
    '',
    '---',
    '',
  ];
  return { text: `${head.join('\n')}${paste}\n`, chars: n, over };
}

// --split: the prompt body + CARS first, then follow-up messages packed into as few files as possible,
// each under the split hint where it can be (TRIMS goes one car per message, r12).
// CARS rides with the prompt body when both fit under the hint; otherwise it becomes the first follow-up.
const carsFits = count([modeBlock, body, carsBlock].join('\n\n')) <= SPLIT_HINT_CHARS;
function followupFiles() {
  const msgs = [];
  if (!carsFits) msgs.push(['후속 0. 아래 CARS를 코드 상수로 넣고 구경 띠·필터에 써 줘. 다른 섹션은 바꾸지 마.', carsBlock]);
  const bySlug = [...new Set(trims.map((t) => t.car_slug))];
  bySlug.forEach((slug, i) => {
    const part = trims.filter((t) => t.car_slug === slug);
    msgs.push([i === 0
      ? '후속 A-1. 아래 TRIMS를 코드 상수로 넣고 "한국 트림 · 공식 가격" 섹션과 가격 사다리에 써 줘. 다른 섹션은 바꾸지 마.'
      : `후속 A-${i + 1}. 아래 행(${slug})을 TRIMS 배열 끝에 이어 붙여 줘. 다른 섹션은 바꾸지 마.`, block(i === 0 ? 'TRIMS' : 'TRIMS (이어서)', rowsJson(part))]);
  });
  msgs.push(['후속 B. 아래 LABELS와 REVIEWS를 코드 상수로 넣고 합의 지도 규칙(첫 메시지)에 따라 표시해 줘. 다른 섹션은 바꾸지 마.', labelsBlock, reviewsBlock]);
  msgs.push(['후속 C. 아래 EDGES를 코드 상수로 넣고 상세 패널의 "다음에 구경할 차"에 써 줘. reason_ko는 그대로 쓴다.', edgesBlock]);
  msgs.push(['후속 D. 아래 COMMENTS와 DISCLOSURE를 코드 상수로 넣고 "전문가는 이렇게 봤어요"와 "이렇게 만듭니다"의 공개 문구에 써 줘.', commentsBlock, disclosureBlock]);
  msgs.push(['후속 E. 아래 IMAGES를 코드 상수로 넣어 줘. 사진 파일은 따로 첨부하는 같은 이름의 파일만 쓰고, 작성자·라이선스·출처·수정 내용 표기를 그대로 둬. 다른 섹션은 바꾸지 마.', imagesBlock]);
  const packs = [];
  for (const m of msgs) {
    const last = packs[packs.length - 1];
    if (last && count([...last, ...m].join('\n\n')) <= SPLIT_HINT_CHARS) last.push(...m); else packs.push([...m]);
  }
  return packs.map((parts, i) => [i === 0 ? 'paste_followups.md' : `paste_followups_${i + 1}.md`,
    doc(`Lovable 붙여넣기 번들 (후속 ${i + 1}/${packs.length})`, parts, i + 1 < packs.length ? `다음 파일: paste_followups_${i + 2}.md` : '')]);
}
const files = split
  ? [['paste_bundle.md', doc(`Lovable 붙여넣기 번들 (본문${carsFits ? ' + CARS' : ''})`, carsFits ? [modeBlock, body, carsBlock] : [modeBlock, body], '이어서 paste_followups*.md의 후속 메시지를 순서대로 보낸다.')], ...followupFiles()]
  : [['paste_bundle.md', doc('Lovable 붙여넣기 번들', [modeBlock, body, carsBlock, trimsBlock, labelsBlock, reviewsBlock, edgesBlock, commentsBlock, disclosureBlock, imagesBlock])]];

// Stop before writing anything when an address or key would be pasted into Lovable (G1).
const hits = files.flatMap(([name, d]) => findSecrets(d.text).map((h) => `${name}: ${h.kind} ${h.sample}`));
if (hits.length) {
  hits.forEach((h) => console.error(`  ✗ ${h}`));
  fail(`email or key pattern found (${hits.length}); nothing written`);
}

mkdirSync(outDir, { recursive: true });
// A previous --split run must not leave a stale followups file next to a single bundle.
// earlier runs must not leave stale follow-up files next to the new ones
for (const f of existsSync(outDir) ? readdirSync(outDir) : []) if (/^paste_followups(_\d+)?\.md$/.test(f)) rmSync(path.join(outDir, f), { force: true });
for (const [name, d] of files) {
  writeFileSync(path.join(outDir, name), d.text);
  console.log(`build-lovable-bundle: ${path.relative(process.cwd(), path.join(outDir, name))} — ${d.chars.toLocaleString('ko-KR')}자`);
  if (d.over) console.warn(`  ! 분할 권장 기준(임의) ${SPLIT_HINT_CHARS.toLocaleString('ko-KR')}자를 넘는다${split ? '' : '. --split 사용을 고려'}. Lovable 한도는 확인되지 않은 값이다.`);
}
console.log(`  ${summaryLine}`);
