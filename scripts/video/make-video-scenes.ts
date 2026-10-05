// D-102 / D-105 video pipeline, step 1: scene JSON for one listed car in one of four formats, public data only.
// Usage: pnpm video:scenes <brand>/<model> --format price_ladder|photo_tour|spec_glance|consensus [--out dist/video]
//   Reads the public v_* views with the anon key (local stack by default; NEXT_PUBLIC_SUPABASE_URL +
//   NEXT_PUBLIC_SUPABASE_ANON_KEY to read production — read-only). Spec check dates come from the repo's
//   supabase/seed/trim_specs_kr.csv (the public view carries the source, not the date).
//   Output: dist/video/<generation>/<format>/scenes.json + photos/*.jpg (downloaded once, for render-frames.ts).
//   consensus only when the car's review intelligence is PUBLISHED (TIER_A). No score, rank or recommendation words.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { parseCsv } from '../../packages/schemas/src/csv';
import { FUEL_KO, licenseLabel, priceRange, VAT_NOT_STATED_KO, wonShort, type BrowseHub, type VehicleImage } from '../../apps/web/src/lib/public/browse';
import { specSummary, SUMMARY_SPECS } from '../../apps/web/src/lib/public/spec-summary';
import { ALL_DIMS, DIM_LABEL, GRADE_LABEL } from '../../apps/web/src/lib/public/labels';

export const FORMATS = ['price_ladder', 'photo_tour', 'spec_glance', 'consensus'] as const;
export type Format = (typeof FORMATS)[number];
// "최고 출력·최고 속도" are spec names, so only the verdict forms of 최고 are banned
export const BANNED = /총점|1위|추천|승자|최고의|최고급|베스트|가장 좋은|순위/;

export type Photo = { id: string; author: string | null; license: string; license_label: string; license_url: string | null; source_page_url: string; changes: string | null; file: string; credit: string };
export type Scene = {
  n: number; kind: 'title' | 'ladder' | 'photo' | 'specs' | 'consensus' | 'outro'; duration_s: number;
  heading: string; lines: string[]; subtitle: string; photo: Photo | null;
  bars?: { label: string; value: string; frac: number }[]; // price ladder (official prices, ascending) or consensus counts
  stack?: { label: string; pos: number; neu: number; neg: number; grade: string }[];
  sources: string[];
};
export type SceneFile = {
  generation: string; brand: string; model: string; name: string; format: Format; made_at: string; site: string; rule: 'D-102 public data only';
  prices: { range: string | null; vat_note: string; verified_at: string | null; source_urls: string[] } | null;
  specs: { source_urls: string[]; checked_at: string[] } | null;
  photos: Photo[]; scenes: Scene[];
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALLOWED_HOSTS = ['commons.wikimedia.org', 'upload.wikimedia.org', 'live.staticflickr.com', 'images.unsplash.com', 'images.pexels.com'];

function connect() {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!url || !anon) {
    const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
    url = get('API_URL'); anon = get('ANON_KEY');
  }
  return { url, db: createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function buildScenes(target: string, format: Format, outRoot: string): Promise<{ dir: string; file: SceneFile }> {
  const [brand, model] = target.split('/') as [string, string];
  const { url, db } = connect();
  const site = (process.env.VIDEO_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://carlens-pi.vercel.app').replace(/\/$/, '').replace(/^https?:\/\//, '');
  const { data: hubs } = await db.from('v_browse_hub').select('*').eq('brand_slug', brand).eq('model_slug', model).order('start_year', { ascending: false, nullsFirst: false });
  const hub = (hubs?.[0] ?? null) as BrowseHub | null;
  if (!hub) throw new Error(`${target}: not a listed car (D-88)`);
  if (format === 'consensus' && !hub.has_review_intelligence) throw new Error(`${target}: consensus format needs published review intelligence (TIER_A)`);
  const { data: imgs } = await db.from('v_vehicle_images').select('*').eq('generation_slug', hub.generation_slug).order('sort_order');
  const checked = ((imgs ?? []) as VehicleImage[]).filter((i) => i.storage_path || i.image_url);
  if (!checked.length) throw new Error(`${target}: no checked photo yet`);

  const dir = path.join(outRoot, hub.generation_slug, format);
  mkdirSync(path.join(dir, 'photos'), { recursive: true });
  const photos: Photo[] = [];
  for (const p of checked.slice(0, format === 'photo_tour' ? 5 : 3)) {
    const src = p.storage_path ? `${url}/storage/v1/object/public/${p.storage_path}` : p.image_url!;
    if (!src.startsWith(url) && !ALLOWED_HOSTS.includes(new URL(src).hostname)) continue;
    const file = path.join('photos', `${p.image_id}.jpg`);
    if (!existsSync(path.join(dir, file))) {
      const res = await fetch(src, { headers: { 'user-agent': 'carlens-video/1.0' } });
      if (!res.ok) continue;
      writeFileSync(path.join(dir, file), Buffer.from(await res.arrayBuffer()));
    }
    const lic = licenseLabel(p.license);
    photos.push({ id: p.image_id, author: p.author, license: p.license, license_label: lic, license_url: p.license_url, source_page_url: p.source_page_url, changes: p.changes, file,
      credit: `사진: ${p.author ?? '작성자 미표기'} · ${lic}${p.changes ? ` · ${p.changes}` : ''}` });
  }
  if (!photos.length) throw new Error(`${target}: photos could not be fetched`);
  const pick = (i: number) => photos[i % photos.length]!;

  const name = `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name}`;
  const gen = hub.generation_code !== '현행' ? ` ${hub.generation_code}` : '';
  const t = hub.kr_trims;
  const lo = t[0]?.price ?? null, hi = t.at(-1)?.price ?? null;
  const vat = t.some((r) => r.vat_status === 'NOT_STATED');
  const vatNote = vat ? `공식 페이지 표시 가격 · ${VAT_NOT_STATED_KO}` : '공식 가격표 기준 · 옵션·프로모션 제외';
  const priceSources = [...new Set(t.map((r) => r.official_source_url).filter(Boolean) as string[])];
  const specRows = parseCsv(readFileSync(path.join(ROOT, 'supabase', 'seed', 'trim_specs_kr.csv'), 'utf8')).filter((r) => r.generation_slug === hub.generation_slug);
  const specSources = [...new Set(t.map((r) => r.specs_source_url).filter(Boolean) as string[])];
  const page = `${site}/cars/${brand}/${model}`;
  const scenes: Scene[] = [];
  const add = (s: Omit<Scene, 'n'>) => scenes.push({ n: scenes.length + 1, ...s });

  add({ kind: 'title', duration_s: 3, heading: name + gen, lines: [{ price_ladder: '국내 트림별 공식 가격', photo_tour: '출처를 밝힌 사진으로 둘러보기', spec_glance: '국내 공식 제원 한눈에', consensus: '해외·국내 리뷰는 어디서 갈렸나' }[format]],
    subtitle: `${name}${gen}. ${{ price_ladder: '국내 트림별 공식 가격을 정리했습니다.', photo_tour: '출처를 밝힌 사진으로 둘러봅니다.', spec_glance: '국내 공식 제원을 정리했습니다.', consensus: '해외·국내 리뷰가 항목별로 어떻게 평가했는지 봅니다.' }[format]}`,
    photo: pick(0), sources: [pick(0).source_page_url] });

  if (format === 'price_ladder') {
    if (lo == null) throw new Error(`${target}: no verified KR price`);
    const rows = t.slice(0, 8);
    const max = Math.max(...rows.map((r) => r.price));
    add({ kind: 'ladder', duration_s: 3 + Math.min(rows.length, 8) * 0.6, heading: '국내 공식 가격 (가격 낮은 순)', lines: [priceRange(lo, hi)!, vatNote, t.length > rows.length ? `외 ${t.length - rows.length}개 트림은 carlens에서` : ''].filter(Boolean),
      bars: rows.map((r) => ({ label: r.name, value: `${wonShort(r.price)}원`, frac: r.price / max })),
      subtitle: `국내 트림 ${t.length}개, 공식 가격 ${priceRange(lo, hi)}.`, photo: pick(1), sources: priceSources });
  } else if (format === 'photo_tour') {
    photos.slice(0, 5).forEach((p, i) => add({ kind: 'photo', duration_s: 3, heading: i === 0 ? name + gen : '', lines: [], subtitle: `${name} 사진 ${i + 1}. ${p.credit}.`, photo: p, sources: [p.source_page_url] }));
  } else if (format === 'spec_glance') {
    const spec = specSummary(t);
    const lines = SUMMARY_SPECS.filter((s) => spec.specs[s.key]).map((s) => `${s.label} ${spec.specs[s.key]}`);
    if (!lines.length) throw new Error(`${target}: no official specs`);
    const fuels = spec.fuels.join(' · ');
    add({ kind: 'specs', duration_s: 5, heading: '국내 공식 제원 (트림 범위)', lines: [...lines.slice(0, 6), fuels ? `연료 ${fuels}` : ''].filter(Boolean),
      subtitle: `국내 공식 제원: ${lines.slice(0, 3).join(', ')}. 표기 기준은 브랜드마다 다릅니다.`, photo: pick(1), sources: specSources });
    if (lines.length > 6) add({ kind: 'specs', duration_s: 4, heading: '국내 공식 제원 (계속)', lines: lines.slice(6), subtitle: `${lines.slice(6).join(', ')}.`, photo: pick(2), sources: specSources });
  } else {
    type Row = { dimension: string; pos: number; neu: number; neg: number; review_count: number; insufficient: boolean; grade: string | null };
    const { data } = await db.from('v_consensus_latest').select('dimension,pos,neu,neg,review_count,insufficient,grade').eq('generation_slug', hub.generation_slug).eq('scope', 'GLOBAL');
    const rows = ALL_DIMS.map((d) => ((data ?? []) as Row[]).find((r) => r.dimension === d)).filter((r): r is Row => !!r && !r.insufficient && r.review_count > 0);
    if (!rows.length) throw new Error(`${target}: no consensus rows with enough reviews`);
    for (let i = 0; i < rows.length; i += 3) {
      const part = rows.slice(i, i + 3);
      add({ kind: 'consensus', duration_s: 5, heading: i ? '리뷰 합의 (계속)' : '해외·국내 리뷰 합의 (항목 순서 고정)', lines: ['막대: 긍정 · 중립 · 부정 리뷰 수'],
        stack: part.map((r) => ({ label: DIM_LABEL[r.dimension]!, pos: r.pos, neu: r.neu, neg: r.neg, grade: GRADE_LABEL[r.grade ?? ''] ?? '' })),
        subtitle: part.map((r) => `${DIM_LABEL[r.dimension]} 긍정 ${r.pos}·부정 ${r.neg}`).join(', ') + ` (리뷰 수 기준).`, photo: pick(i / 3 + 1), sources: [`https://${page}#review-intelligence`] });
    }
  }

  const credits = [...new Set(scenes.map((s) => s.photo?.credit).filter(Boolean) as string[])];
  add({ kind: 'outro', duration_s: 4, heading: '출처와 근거', lines: [`출처: ${page}`, ...credits.slice(0, 4), '점수·순위 없이 공식 정보와 리뷰 근거만'], subtitle: `출처와 근거는 ${page}에서 확인하세요.`, photo: pick(0), sources: [`https://${page}`] });

  for (const s of scenes) { const text = [s.heading, ...s.lines, s.subtitle, ...(s.bars ?? []).map((b) => b.label)].join(' '); if (BANNED.test(text.replace('점수·순위 없이', ''))) throw new Error(`scene ${s.n}: banned wording`); }

  const file: SceneFile = {
    generation: hub.generation_slug, brand, model, name: name + gen, format, made_at: new Date().toISOString(), site, rule: 'D-102 public data only',
    prices: lo == null ? null : { range: priceRange(lo, hi), vat_note: vatNote, verified_at: t.map((r) => r.verified_at).sort().at(-1)?.slice(0, 10) ?? null, source_urls: priceSources },
    specs: specSources.length ? { source_urls: specSources, checked_at: [...new Set(specRows.map((r) => r.checked_at).filter(Boolean) as string[])] } : null,
    photos, scenes,
  };
  writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify(file, null, 2));
  return { dir, file };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith('--') && a.includes('/'));
  const format = (args.includes('--format') ? args[args.indexOf('--format') + 1] : 'price_ladder') as Format;
  const outRoot = path.resolve(ROOT, args.includes('--out') ? args[args.indexOf('--out') + 1]! : 'dist/video');
  if (!target || !FORMATS.includes(format)) { console.error(`usage: pnpm video:scenes <brand>/<model> --format ${FORMATS.join('|')}`); process.exit(1); }
  buildScenes(target, format, outRoot).then(({ dir, file }) => console.log(`${file.scenes.length} scenes (${format}) -> ${dir}`)).catch((e) => { console.error(String(e.message ?? e)); process.exitCode = 1; });
}
