// D-102 VIDEO_ASSETS_FROM_DATA_ONLY, step 1: scene assets for one listed car, from public data only.
// Usage: pnpm video:scenes <brand>/<model> [--out dist/video]
//   Reads the public v_* views with the anon key (local stack by default; NEXT_PUBLIC_SUPABASE_URL +
//   NEXT_PUBLIC_SUPABASE_ANON_KEY for production — read-only). Writes dist/video/<slug>/scenes.json, 01.png … (1080×1920)
//   and subtitles.txt. Photos are checked ones with their author and license on every frame; prices as the
//   importer states them (VAT note kept); specs as stated; review consensus lines only when the car is published.
//   No rendering into video, no upload, no video library (D-102). No score, rank or recommendation words.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { FUEL_KO, licenseLabel, priceRange, VAT_NOT_STATED_KO, type BrowseHub, type VehicleImage } from '../apps/web/src/lib/public/browse';
import { specSummary, SUMMARY_SPECS } from '../apps/web/src/lib/public/spec-summary';
import { ALL_DIMS, DIM_LABEL, GRADE_LABEL } from '../apps/web/src/lib/public/labels';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(ROOT, 'apps/web/package.json'))('sharp') as typeof import('sharp');
const W = 1080, H = 1920;
const BANNED = /총점|1위|추천|승자|최고|베스트|가장 좋은/;
const ALLOWED_HOSTS = ['commons.wikimedia.org', 'upload.wikimedia.org', 'live.staticflickr.com', 'images.unsplash.com', 'images.pexels.com'];

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith('--') && a.includes('/'));
const outRoot = path.resolve(ROOT, args.includes('--out') ? args[args.indexOf('--out') + 1]! : 'dist/video');
if (!target) { console.error('usage: pnpm video:scenes <brand>/<model> [--out dist/video]'); process.exit(1); }
const [brand, model] = target.split('/') as [string, string];

let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
let anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
if (!url || !anon) {
  const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
  url = get('API_URL'); anon = get('ANON_KEY');
}
const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: hubs } = await db.from('v_browse_hub').select('*').eq('brand_slug', brand).eq('model_slug', model).order('start_year', { ascending: false, nullsFirst: false });
const hub = (hubs?.[0] ?? null) as BrowseHub | null;
if (!hub) { console.error(`${target}: not a listed car (D-88)`); process.exit(1); }
const { data: imgs } = await db.from('v_vehicle_images').select('*').eq('generation_slug', hub.generation_slug).order('sort_order');
const photos = ((imgs ?? []) as VehicleImage[]).filter((i) => i.storage_path || i.image_url).slice(0, 4);
if (!photos.length) { console.error(`${target}: no checked photo yet`); process.exit(1); }
type Row = { dimension: string; scope: string; pos: number; neu: number; neg: number; review_count: number; insufficient: boolean; grade: string | null };
const consensus = hub.has_review_intelligence
  ? (((await db.from('v_consensus_latest').select('dimension,scope,pos,neu,neg,review_count,insufficient,grade').eq('generation_slug', hub.generation_slug).eq('scope', 'GLOBAL')).data ?? []) as Row[])
  : [];

const name = `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name}`;
const gen = hub.generation_code !== '현행' ? ` ${hub.generation_code}` : '';
const credit = (p: VehicleImage) => `사진: ${p.author ?? '작성자 미표기'} · ${licenseLabel(p.license)}${p.changes ? ` · ${p.changes}` : ''}`;
const srcOf = (p: VehicleImage) => (p.storage_path ? `${url}/storage/v1/object/public/${p.storage_path}` : p.image_url!);

type Scene = { n: number; kind: 'title' | 'price' | 'specs' | 'consensus' | 'outro'; photo_id: string; credit: string; lines: string[]; subtitle: string; sources: string[] };
const scenes: Scene[] = [];
const pick = (i: number) => photos[i % photos.length]!;
const t = hub.kr_trims;
const lo = t[0]?.price ?? null, hi = t.at(-1)?.price ?? null;
const vat = t.some((r) => r.vat_status === 'NOT_STATED');
const page = `carlens-pi.vercel.app/cars/${brand}/${model}`;
const official = [...new Set(t.map((r) => r.official_source_url).filter(Boolean) as string[])];

scenes.push({ n: 1, kind: 'title', photo_id: pick(0).image_id, credit: credit(pick(0)), lines: [name + gen, '국내 공식 가격과 출처 있는 리뷰로 보기'], subtitle: `${name}${gen}, 국내 공식 가격과 출처 있는 리뷰로 살펴봅니다.`, sources: [pick(0).source_page_url] });
if (lo != null) {
  const fuels = [...new Set(t.map((r) => (r.fuel ? FUEL_KO[r.fuel] ?? r.fuel : null)).filter(Boolean))].join(' · ');
  scenes.push({ n: 2, kind: 'price', photo_id: pick(1).image_id, credit: credit(pick(1)), lines: ['국내 공식 가격', priceRange(lo, hi)!, `국내 트림 ${t.length}개${fuels ? ` · ${fuels}` : ''}`, vat ? `공식 표시 가격 · ${VAT_NOT_STATED_KO}` : '공식 가격표 기준 · 옵션·프로모션 제외'],
    subtitle: `국내 트림 ${t.length}개, 공식 가격은 ${priceRange(lo, hi)}입니다.${vat ? ` 공식 페이지 표시 가격이며 ${VAT_NOT_STATED_KO}.` : ' 옵션과 프로모션은 제외한 공식 가격표 기준입니다.'}`, sources: official });
}
const spec = specSummary(t);
const specLines = SUMMARY_SPECS.filter((s) => spec.specs[s.key]).slice(0, 5).map((s) => `${s.label} ${spec.specs[s.key]}`);
if (specLines.length) scenes.push({ n: scenes.length + 1, kind: 'specs', photo_id: pick(2).image_id, credit: credit(pick(2)), lines: ['국내 공식 제원 (트림 범위)', ...specLines],
  subtitle: `국내 공식 제원은 ${specLines.join(', ')}입니다. 표기 기준은 브랜드마다 다릅니다.`, sources: [...new Set(t.map((r) => r.specs_source_url).filter(Boolean) as string[])] });
const rows = ALL_DIMS.map((d) => consensus.find((r) => r.dimension === d)).filter((r): r is Row => !!r && !r.insufficient && r.review_count > 0).slice(0, 4);
if (rows.length) scenes.push({ n: scenes.length + 1, kind: 'consensus', photo_id: pick(3).image_id, credit: credit(pick(3)), lines: ['해외·국내 리뷰 합의', ...rows.map((r) => `${DIM_LABEL[r.dimension]} · 리뷰 ${r.review_count}편 · 긍정 ${r.pos} 중립 ${r.neu} 부정 ${r.neg} · ${GRADE_LABEL[r.grade ?? ''] ?? ''}`)],
  subtitle: `리뷰 합의: ${rows.map((r) => `${DIM_LABEL[r.dimension]}은 리뷰 ${r.review_count}편 중 긍정 ${r.pos}, 부정 ${r.neg}`).join('; ')}. 근거는 carlens에서 확인할 수 있습니다.`, sources: [`https://${page}#review-intelligence`] });
scenes.push({ n: scenes.length + 1, kind: 'outro', photo_id: pick(0).image_id, credit: credit(pick(0)), lines: ['출처와 함께 보기', page, '점수·순위 없이 공식 정보와 리뷰 근거만'], subtitle: `출처와 근거는 ${page}에서 확인하세요.`, sources: [`https://${page}`] });

for (const s of scenes) { const text = [...s.lines, s.subtitle].join(' '); if (BANNED.test(text)) { console.error(`scene ${s.n}: banned wording`); process.exit(1); } }

const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function frame(s: Scene, p: VehicleImage) {
  const src = srcOf(p);
  if (!ALLOWED_HOSTS.includes(new URL(src).hostname) && !src.startsWith(url)) throw new Error(`photo host not allowed: ${src}`);
  const res = await fetch(src, { headers: { 'user-agent': 'carlens-video-scenes/1.0' } });
  if (!res.ok) throw new Error(`photo ${p.image_id}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const bg = await sharp(buf).resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: 0.45 }).toBuffer();
  const fg = await sharp(buf).resize(W, 760, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const big = s.kind === 'title' ? 76 : 60;
  const text = s.lines.map((l, i) => `<text x="72" y="${1240 + i * (i === 0 ? big + 24 : 70)}" font-family="Malgun Gothic, Apple SD Gothic Neo, Noto Sans KR, sans-serif" font-size="${i === 0 ? big : 44}" font-weight="${i === 0 ? 700 : 400}" fill="#fff">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${text}
    <text x="72" y="${H - 96}" font-family="Malgun Gothic, Noto Sans KR, sans-serif" font-size="28" fill="#d9dad6">${esc(s.credit)}</text>
    <text x="72" y="${H - 52}" font-family="Malgun Gothic, Noto Sans KR, sans-serif" font-size="28" fill="#d9dad6">carlens · ${esc(page)}</text></svg>`;
  return sharp(bg).composite([{ input: fg, top: 300, left: 0 }, { input: Buffer.from(svg), top: 0, left: 0 }]).png().toBuffer();
}

const dir = path.join(outRoot, hub.generation_slug);
mkdirSync(dir, { recursive: true });
const byId = new Map(photos.map((p) => [p.image_id, p]));
for (const s of scenes) writeFileSync(path.join(dir, `${String(s.n).padStart(2, '0')}.png`), await frame(s, byId.get(s.photo_id)!));
writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify({ generation: hub.generation_slug, name: name + gen, made_at: new Date().toISOString(), rule: 'D-102 public data only', scenes }, null, 2));
writeFileSync(path.join(dir, 'subtitles.txt'), scenes.map((s) => `${String(s.n).padStart(2, '0')} ${s.subtitle}\n   [${s.credit}]`).join('\n') + '\n');
console.log(`${scenes.length} scenes -> ${dir}`);
