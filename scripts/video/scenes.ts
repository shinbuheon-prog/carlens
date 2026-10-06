// D-102 / D-105 video pipeline, step 1 (pure part): turn public browse data into the scene list of one YouTube Short
// (1080×1920, four formats). No I/O here: make-video-scenes.ts reads the v_* views and calls composeScenes(); the
// self-test feeds a clearly synthetic fixture. Every sentence is a Korean statement of fact built from the data
// (official KR prices with their VAT statement, official KR specs with source and check date, rights-checked photos
// with author and license, published TIER_A consensus counts). No score, rank, recommendation, ad or call to action.
import type { BrowseHub, BrowseTrim } from '../../apps/web/src/lib/public/browse';
import { FUEL_KO, VAT_NOT_STATED_KO, wonShort } from '../../apps/web/src/lib/public/browse';
import { SUMMARY_SPECS } from '../../apps/web/src/lib/public/spec-summary';
import { DIM_LABEL } from '../../apps/web/src/lib/public/labels';

export const FORMATS = ['price_ladder', 'photo_tour', 'spec_glance', 'consensus'] as const;
export type Format = (typeof FORMATS)[number];
export const FORMAT_TITLE: Record<Format, string> = { price_ladder: '국내 트림별 공식 가격', photo_tour: '출처를 밝힌 사진으로 보기', spec_glance: '국내 공식 제원', consensus: '리뷰 합의 리포트' };

// 05 §금지어 + ticket: score / rank / recommendation / best / popularity / value-for-money / lowest price / superiority.
// "최고 출력·최고 속도" are spec names, so only the verdict forms of 최고 are banned.
export const BANNED = /총점|점수|순위|1위|추천|승자|최고의|최고급|베스트|가장 좋은|인기|가성비|최저가|우위|우월|압도|더 낫|넘버 ?원|no\.? ?1/i;
// No ads, dealer channels or contact collection inside a video; no exclamation or appeal.
export const BANNED_AD = /광고|딜러|문의|연락처|상담|구독|좋아요|알림 설정|지금 바로|놓치지/;
export const APPEAL = /[!?！？]|하세요|보세요|해보세요|추천/;
export const MAX_SUBTITLE_LINES = 2;
export const VIDEO_SKIPPED_DIMS = ['VALUE'];
export const TARGET_SECONDS: [number, number] = [30, 45]; // Shorts target (ticket); verify warns outside, fails outside 15~60
// photo_tour: each photo holds PHOTO_SECONDS_MIN~PHOTO_SECONDS_MAX s, stretched so title + photos + outro reaches the
// 30 s target (3 photos → 6 s each = 30 s, 4 → 4.5 s, 5 → 3.6 s). The 3 s floor is the P3-2 ticket value.
export const PHOTO_SECONDS_MIN = 3, PHOTO_SECONDS_MAX = 6, TITLE_SECONDS = 5, OUTRO_SECONDS = 7;
export const photoSeconds = (n: number) => Math.min(PHOTO_SECONDS_MAX, Math.max(PHOTO_SECONDS_MIN, Math.round(((TARGET_SECONDS[0] - TITLE_SECONDS - OUTRO_SECONDS) / n) * 10) / 10));

export type Photo = { id: string; author: string | null; license: string; license_label: string; license_url: string | null; source_page_url: string; changes: string | null; file: string; credit: string };
export type SceneKind = 'title' | 'ladder' | 'vat' | 'photo' | 'specs' | 'sources' | 'consensus_common' | 'consensus_mixed' | 'link' | 'outro';
export type Bar = { label: string; value: string; frac: number };
export type Item = { label: string; detail: string; pos?: number; neg?: number };
export type Scene = {
  n: number; kind: SceneKind; duration_s: number;
  heading: string; lines: string[]; subtitle: string; // subtitle: ≤2 lines joined by '\n'
  photo: Photo | null; bars?: Bar[]; items?: Item[]; sources: string[];
};
export type SceneFile = {
  schema: 'carlens.video.scenes/2'; rule: 'D-102 public data only';
  generation: string; brand: string; model: string; name: string; format: Format; made_at: string;
  site: string; page_url: string; made_by: 'AI 제작';
  prices: { range: string; vat_statuses: ('INCLUDED_STATED' | 'NOT_STATED')[]; vat_note: string; verified_at: string | null; source_urls: string[] } | null;
  specs: { source_urls: string[]; checked_at: string[] } | null;
  consensus: { scope: 'GLOBAL'; as_of: string | null; algorithm_version: string | null } | null;
  photos: Photo[]; scenes: Scene[];
};
export type ConsensusRow = { dimension: string; scope: string; pos: number; neu: number; neg: number; review_count: number; source_count: number; insufficient: boolean; grade: string | null; as_of: string | null; algorithm_version: string | null };
export type SceneInput = {
  hub: BrowseHub; photos: Photo[]; format: Format; site: string; made_at: string;
  consensus?: ConsensusRow[]; // v_consensus_latest rows (published generations only)
  specCheckedAt?: string[]; // specs_checked_at values (the public view exposes the source, not the date)
};

// exit code 2 = nothing to make a video from (no published report / no checked photo); 1 = everything else
export class SceneError extends Error { constructor(message: string, public exitCode: 1 | 2 = 1) { super(message); } }

export const millionWon = (n: number) => `${(n / 1_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}백만 원`;
export const krDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : null);
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
// one line per site: per-trim pages on the same site read as one source ("configure.bmw.co.kr 공식 제원 · 페이지 12개")
const hostLines = (urls: string[], label: string) => [...new Set(urls.map(host))].map((h) => { const n = urls.filter((u) => host(u) === h).length; return n > 1 ? `${h} ${label} · 페이지 ${n}개` : `${h} ${label}`; });
const hostList = (urls: string[]) => [...new Set(urls.map(host))].join(', ');
export const licenseLabel = (l: string) => (l === 'UNSPLASH' ? 'Unsplash 라이선스' : l === 'PEXELS' ? 'Pexels 라이선스' : l);
export const photoCredit = (p: { author: string | null; license: string; changes: string | null }) => `사진: ${p.author ?? '작성자 미표기'} · ${licenseLabel(p.license)}${p.changes ? ` · ${p.changes}` : ''}`;
export const carName = (hub: Pick<BrowseHub, 'brand_name' | 'brand_name_ko' | 'model_name' | 'model_name_ko' | 'generation_code'>) =>
  `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name}${hub.generation_code && hub.generation_code !== '현행' ? ` ${hub.generation_code}` : ''}`;

export function checkWording(scenes: Scene[]): string[] {
  const bad: string[] = [];
  for (const s of scenes) {
    const text = [s.heading, ...s.lines, s.subtitle, ...(s.bars ?? []).map((b) => b.label), ...(s.items ?? []).flatMap((i) => [i.label, i.detail])].join(' ');
    if (BANNED.test(text)) bad.push(`scene ${s.n}: banned wording (score/rank/recommendation)`);
    if (BANNED_AD.test(text)) bad.push(`scene ${s.n}: ad / dealer / contact wording`);
    if (APPEAL.test(s.subtitle) || APPEAL.test(s.lines.join(' '))) bad.push(`scene ${s.n}: exclamation or appeal`);
    if (s.subtitle.split('\n').length > MAX_SUBTITLE_LINES) bad.push(`scene ${s.n}: subtitle has more than ${MAX_SUBTITLE_LINES} lines`);
    if (s.photo && !s.photo.credit) bad.push(`scene ${s.n}: photo without credit`);
  }
  return bad;
}

export function composeScenes(i: SceneInput): SceneFile {
  const { hub, photos, format, site } = i;
  if (!photos.length) throw new SceneError(`${hub.brand_slug}/${hub.model_slug}: no rights-checked public photo (D-83)`, 2);
  const name = carName(hub);
  const page = `${site}/cars/${hub.brand_slug}/${hub.model_slug}`;
  const trims: BrowseTrim[] = [...hub.kr_trims].sort((a, b) => a.price - b.price);
  const pick = (k: number) => photos[k % photos.length]!;
  const scenes: Scene[] = [];
  const add = (s: Omit<Scene, 'n'>) => scenes.push({ n: scenes.length + 1, ...s });

  const priceSources = [...new Set(trims.map((t) => t.official_source_url).filter((u): u is string => !!u))];
  const vatStatuses = [...new Set(trims.map((t) => t.vat_status))];
  const vatLines = [
    vatStatuses.includes('INCLUDED_STATED') ? '공식 가격표에 VAT 포함이 명시된 가격' : '',
    vatStatuses.includes('NOT_STATED') ? `${VAT_NOT_STATED_KO}: 공식 페이지가 VAT 포함 여부를 적지 않음` : '',
    '옵션·프로모션·세제 혜택 제외',
  ].filter(Boolean);
  const vatNote = vatStatuses.includes('NOT_STATED') ? `공식 페이지 표시 가격 · ${VAT_NOT_STATED_KO}` : '공식 가격표 기준(VAT 포함 명시) · 옵션·프로모션 제외';
  const priceVerified = krDate(trims.map((t) => t.verified_at).sort().at(-1) ?? null);
  const lo = trims[0]?.price ?? null, hi = trims.at(-1)?.price ?? null;
  const priceRangeText = lo == null ? null : hi == null || hi === lo ? `${wonShort(lo)} 원` : `${wonShort(lo)}~${wonShort(hi)} 원`;
  const specSources = [...new Set(trims.map((t) => t.specs_source_url).filter((u): u is string => !!u))];

  // 1. title: car name + what this video lists
  add({ kind: 'title', duration_s: TITLE_SECONDS, heading: name, lines: [FORMAT_TITLE[format]],
    subtitle: `${name}.\n${{ price_ladder: '국내 트림별 공식 가격을 정리했습니다.', photo_tour: '출처를 밝힌 공개 사진입니다.', spec_glance: '국내 공식 제원을 정리했습니다.', consensus: '게시된 리뷰 합의 리포트를 정리했습니다.' }[format]}`,
    photo: pick(0), sources: [pick(0).source_page_url] });

  if (format === 'price_ladder') {
    if (lo == null || !trims.length) throw new SceneError(`${name}: no official KR price in v_browse_hub`, 2);
    const max = Math.max(...trims.map((t) => t.price));
    const PER = 7;
    for (let k = 0; k < trims.length; k += PER) {
      const part = trims.slice(k, k + PER);
      add({ kind: 'ladder', duration_s: 4 + part.length * 0.8, heading: k ? '국내 공식 가격 (계속)' : '국내 공식 가격 · 낮은 가격부터', lines: ['단위: 백만 원'],
        bars: part.map((t) => ({ label: t.name, value: millionWon(t.price), frac: t.price / max })),
        subtitle: k ? `트림 ${k + 1}~${k + part.length} (전체 ${trims.length}개).` : `국내 트림 ${trims.length}개, 공식 가격 ${priceRangeText}.`,
        photo: null, sources: priceSources });
    }
    add({ kind: 'vat', duration_s: 5, heading: 'VAT 표기', lines: vatLines, subtitle: vatStatuses.includes('NOT_STATED') ? `${VAT_NOT_STATED_KO}. 공식 페이지가 VAT 포함 여부를 적지 않았습니다.` : '공식 가격표에 VAT 포함이 명시된 가격입니다.', photo: null, sources: priceSources });
    add({ kind: 'sources', duration_s: 7, heading: '출처 · 확인일', lines: [...hostLines(priceSources, '공식 가격'), `가격 확인일 ${priceVerified ?? '미기록'}`],
      subtitle: `출처 ${hostList(priceSources)}.\n확인일 ${priceVerified ?? '미기록'}.`, photo: null, sources: priceSources });
  } else if (format === 'photo_tour') {
    const tour = photos.slice(0, 5);
    if (tour.length < 3) throw new SceneError(`${name}: photo_tour needs 3~5 checked photos, found ${tour.length}`, 2);
    const per = photoSeconds(tour.length);
    tour.forEach((p, k) => add({ kind: 'photo', duration_s: per, heading: '', lines: [], subtitle: `${name} 사진 ${k + 1}/${tour.length}.\n${p.credit}`, photo: p, sources: [p.source_page_url] }));
  } else if (format === 'spec_glance') {
    const specs = SUMMARY_SPECS.map((s) => {
      const v = trims.map((t) => t.specs?.[s.key]).filter((x): x is number => typeof x === 'number');
      if (!v.length) return null;
      const n = (x: number) => x.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
      const lo = Math.min(...v), hi = Math.max(...v);
      return { label: s.label, detail: `${lo === hi ? n(lo) : `${n(lo)}~${n(hi)}`} ${s.unit}` };
    }).filter((x): x is Item => !!x);
    const fuels = [...new Set(trims.map((t) => (t.fuel ? FUEL_KO[t.fuel] ?? t.fuel : null)).filter(Boolean) as string[])];
    const items = [...specs.slice(0, fuels.length ? 5 : 6), ...(fuels.length ? [{ label: '연료', detail: fuels.join(' · ') }] : [])];
    if (items.length < 4 || !specSources.length) throw new SceneError(`${name}: spec_glance needs 4~6 official specs with a source (D-93), found ${items.length}`, 2);
    add({ kind: 'specs', duration_s: 11, heading: '국내 공식 제원 · 트림 범위', lines: ['표기 기준은 브랜드 공식 자료 그대로'], items,
      subtitle: `${items.slice(0, 3).map((x) => `${x.label} ${x.detail}`).join(', ')}.\n${items.slice(3).map((x) => `${x.label} ${x.detail}`).join(', ')}.`, photo: null, sources: specSources });
    const checked = [...new Set((i.specCheckedAt ?? []).map(krDate).filter((d): d is string => !!d))];
    add({ kind: 'sources', duration_s: 7, heading: '출처 · 확인일', lines: [...hostLines(specSources, '공식 제원'), `제원 확인일 ${checked.join(', ') || '미기록'}`],
      subtitle: `출처 ${hostList(specSources)}.\n확인일 ${checked.join(', ') || '미기록'}.`, photo: null, sources: specSources });
  } else {
    if (hub.tier !== 'TIER_A' || !hub.has_review_intelligence) throw new SceneError(`${name}: consensus format needs a PUBLISHED TIER_A report (none published)`, 2);
    // VALUE's product label is 가성비 (docs/00 §4 DIM_LABEL), a word this surface may not use: that dimension stays on the web page only
    const rows = (i.consensus ?? []).filter((r) => r.scope === 'GLOBAL' && !r.insufficient && r.review_count > 0 && !VIDEO_SKIPPED_DIMS.includes(r.dimension));
    if (!rows.length) throw new SceneError(`${name}: no published consensus rows with enough reviews`, 2);
    const common = rows.filter((r) => r.grade === 'AGREEMENT').slice(0, 5);
    const mixed = rows.filter((r) => r.grade === 'SOME_DISAGREEMENT' || r.grade === 'DISAGREEMENT').slice(0, 5);
    const label = (d: string) => DIM_LABEL[d] ?? d;
    const lean = (r: ConsensusRow) => (r.pos > r.neg ? '좋다' : r.neg > r.pos ? '아쉽다' : '중립');
    if (common.length) add({ kind: 'consensus_common', duration_s: 8, heading: '의견이 모인 항목', lines: ['출처 수 = 그 항목을 말한 리뷰 출처'],
      items: common.map((r) => ({ label: label(r.dimension), detail: `${lean(r)} · 출처 ${r.source_count}곳`, pos: r.pos, neg: r.neg })),
      subtitle: `${common.slice(0, 3).map((r) => `${label(r.dimension)} ${lean(r)}(출처 ${r.source_count}곳)`).join(', ')}.`, photo: null, sources: [`${page}#review-intelligence`] });
    if (mixed.length) add({ kind: 'consensus_mixed', duration_s: 8, heading: '의견이 엇갈린 항목', lines: ['좋다 · 아쉽다 = 리뷰 수'],
      items: mixed.map((r) => ({ label: label(r.dimension), detail: `좋다 ${r.pos} · 아쉽다 ${r.neg}`, pos: r.pos, neg: r.neg })),
      subtitle: `${mixed.slice(0, 3).map((r) => `${label(r.dimension)} 좋다 ${r.pos}·아쉽다 ${r.neg}`).join(', ')}.`, photo: null, sources: [`${page}#review-intelligence`] });
    add({ kind: 'link', duration_s: 5, heading: '리포트 전문', lines: [page, '항목별 근거 문장과 출처 링크'], subtitle: `리포트 전문과 근거는 ${page}에 있습니다.`, photo: null, sources: [page] });
  }

  // last: photo authors + licenses, "출처: carlens", "AI 제작"
  const credits = [...new Set(scenes.map((s) => s.photo?.credit).filter((c): c is string => !!c))];
  add({ kind: 'outro', duration_s: OUTRO_SECONDS, heading: '출처', lines: [...credits.slice(0, 5), `출처: carlens · ${site.replace(/^https?:\/\//, '')}`, 'AI 제작'],
    subtitle: `출처: carlens ${site.replace(/^https?:\/\//, '')}.\nAI 제작.`, photo: pick(0), sources: [page] });

  const bad = checkWording(scenes);
  if (bad.length) throw new SceneError(bad.join('; '), 1);
  const c = (i.consensus ?? []).find((r) => r.scope === 'GLOBAL') ?? null;
  return {
    schema: 'carlens.video.scenes/2', rule: 'D-102 public data only',
    generation: hub.generation_slug, brand: hub.brand_slug, model: hub.model_slug, name, format, made_at: i.made_at, site, page_url: page, made_by: 'AI 제작',
    prices: lo == null || !priceRangeText ? null : { range: priceRangeText, vat_statuses: vatStatuses, vat_note: vatNote, verified_at: priceVerified, source_urls: priceSources },
    specs: specSources.length ? { source_urls: specSources, checked_at: [...new Set((i.specCheckedAt ?? []).map(krDate).filter((d): d is string => !!d))] } : null,
    consensus: format === 'consensus' ? { scope: 'GLOBAL', as_of: c?.as_of ?? null, algorithm_version: c?.algorithm_version ?? null } : null,
    photos: [...new Map(scenes.map((s) => s.photo).filter((p): p is Photo => !!p).map((p) => [p.id, p])).values()],
    scenes,
  };
}

export const totalSeconds = (f: SceneFile) => f.scenes.reduce((a, s) => a + s.duration_s, 0);
