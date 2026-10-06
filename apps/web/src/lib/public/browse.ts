// Browse surfaces (Phase 2, 04 §1, 00 D-81·D-88): only the v_* browse views, anon key. Listed generations only.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoverCard, TrimSpecs } from '@carlens/schemas';

export type BrowseTrim = { trim_id: string; name: string; drivetrain: string | null; fuel: string | null; price: number; currency: string; valid_from: string; verified_at: string; official_source_url: string | null; vat_status: 'INCLUDED_STATED' | 'NOT_STATED'; specs?: TrimSpecs | null; specs_source_url?: string | null; specs_checked_at?: string | null };
export type BrowseHub = {
  generation_id: string; generation_slug: string; generation_code: string; start_year: number | null; kr_launch_date: string | null;
  brand_slug: string; brand_name: string; brand_name_ko: string | null; model_slug: string; model_name: string; model_name_ko: string | null;
  segment_code: string | null; segment_name_ko: string | null; body_type: string | null; tier: 'TIER_A' | 'TIER_B';
  has_review_intelligence: boolean; kr_trims: BrowseTrim[];
  brand_test_drive_url: string | null; // D-92
};
export type VehicleImage = { image_id: string; generation_slug: string; storage_path: string | null; image_url: string | null; source_page_url: string; license: string; license_url: string | null; author: string | null; changes: string | null; alt_ko: string | null; sort_order: number };
export type NextCar = { from_generation_slug: string; edge_type: string; rank: number; to_generation_slug: string; generation_code: string; brand_slug: string; brand_name: string; brand_name_ko: string | null; model_slug: string; model_name: string; model_name_ko: string | null; tier: string; start_price: number | null; image_storage_path: string | null; image_url: string | null; image_license: string | null; image_author: string | null; prices_vat_not_stated: boolean; body_type?: string | null };

async function rows<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string): Promise<T[]> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return (data ?? []) as T[];
}

const CARD_COLS = 'generation_id,generation_slug,generation_code,brand_slug,brand_name,brand_name_ko,model_slug,model_name,model_name_ko,segment_code,body_type,tier,start_price,top_price,priced_trim_count,prices_verified_at,image_storage_path,image_url,image_license,image_author,image_source_page_url,has_review_intelligence,listed_at,prices_vat_not_stated,fuels';

export function discoverCards(db: SupabaseClient): Promise<DiscoverCard[]> {
  return rows<DiscoverCard>(db.from('v_discover_cards').select(CARD_COLS).order('brand_slug').order('model_slug'), 'cards');
}
export function brandCards(db: SupabaseClient, brand: string): Promise<DiscoverCard[]> {
  return rows<DiscoverCard>(db.from('v_discover_cards').select(CARD_COLS).eq('brand_slug', brand).order('model_slug'), 'brand cards');
}
export async function brandTestDriveUrl(db: SupabaseClient, brand: string): Promise<string | null> {
  const r = await rows<{ brand_test_drive_url: string | null }>(db.from('v_browse_hub').select('brand_test_drive_url').eq('brand_slug', brand).not('brand_test_drive_url', 'is', null).limit(1), 'brand test drive');
  return r[0]?.brand_test_drive_url ?? null;
}
export function cardsBySlug(db: SupabaseClient, slugs: string[]): Promise<DiscoverCard[]> {
  return slugs.length ? rows<DiscoverCard>(db.from('v_discover_cards').select(CARD_COLS).in('generation_slug', slugs), 'cards') : Promise.resolve([]);
}
export async function browseHubByModel(db: SupabaseClient, brand: string, model: string): Promise<BrowseHub | null> {
  const r = await rows<BrowseHub>(db.from('v_browse_hub').select('*').eq('brand_slug', brand).eq('model_slug', model).order('start_year', { ascending: false, nullsFirst: false }), 'browse hub');
  return r[0] ?? null;
}
export function imagesFor(db: SupabaseClient, slug: string): Promise<VehicleImage[]> {
  return rows<VehicleImage>(db.from('v_vehicle_images').select('*').eq('generation_slug', slug).order('sort_order'), 'images');
}
// body type comes from the listed cards (same anon views) so the next-car tiles draw the same illustration as /discover
// 00 D-112: source URLs whose latest weekly check FAILED (scripts/ops/link-liveness.ts); a failure shows no badge
export async function failedSourceUrls(db: SupabaseClient): Promise<string[]> {
  const { data, error } = await db.from('v_source_link_status').select('url').eq('link_status', 'FAILED');
  return error ? [] : (data ?? []).map((r: { url: string }) => r.url);
}
export async function nextCars(db: SupabaseClient, slug: string): Promise<NextCar[]> {
  const next = await rows<NextCar>(db.from('v_discovery_next').select('*').eq('from_generation_slug', slug).order('rank').limit(8), 'next');
  const slugs = [...new Set(next.map((n) => n.to_generation_slug))];
  const bodies = slugs.length ? await rows<{ generation_slug: string; body_type: string | null }>(db.from('v_discover_cards').select('generation_slug,body_type').in('generation_slug', slugs), 'next bodies') : [];
  const body = new Map(bodies.map((b) => [b.generation_slug, b.body_type]));
  return next.map((n) => ({ ...n, body_type: body.get(n.to_generation_slug) ?? null }));
}

// Public storage bucket for resized copies (S12); a Commons URL is used as is.
export function imageSrc(i: { storage_path?: string | null; image_url?: string | null; image_storage_path?: string | null }, width?: number): string | null {
  const path = i.storage_path ?? i.image_storage_path ?? null;
  // D-91 copies are stored at 1600 and 800 px (…-1600.jpg / …-800.jpg); small slots take the 800 one
  if (path) return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${width && width <= 800 ? path.replace(/-1600\.(jpg|png|webp)$/, '-800.$1') : path}`;
  const url = i.image_url ?? null;
  // Commons Special:FilePath serves a resized copy; cards ask for a smaller one than the hub gallery
  if (url && width && url.includes('/wiki/Special:FilePath/')) return url.replace(/([?&])width=\d+/, `$1width=${width}`).concat(url.includes('width=') ? '' : `${url.includes('?') ? '&' : '?'}width=${width}`);
  return url;
}

// D-91 copies exist at 800 and 1600 px: let the browser pick (phones get 800, retina desktops 1600)
export function imageSrcSet(i: { storage_path?: string | null; image_storage_path?: string | null }): string | undefined {
  const path = i.storage_path ?? i.image_storage_path ?? null;
  if (!path || !/-1600\.(jpg|png|webp)$/.test(path)) return undefined;
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`;
  return `${base}${path.replace(/-1600\.(jpg|png|webp)$/, '-800.$1')} 800w, ${base}${path} 1600w`;
}

// 7,200만~1억 1,670만 원 (다나와식, 만원 단위)
export function wonShort(n: number): string {
  const man = Math.round(n / 10_000);
  const eok = Math.floor(man / 10_000);
  const rest = man % 10_000;
  if (!eok) return `${rest.toLocaleString('ko-KR')}만`;
  return rest ? `${eok}억 ${rest.toLocaleString('ko-KR')}만` : `${eok}억`;
}
// D-83: how each photo license is named on the page
export function licenseLabel(l: string): string {
  return l === 'UNSPLASH' ? 'Unsplash 라이선스' : l === 'PEXELS' ? 'Pexels 라이선스' : l;
}

// D-90: an official consumer price shown without a VAT statement carries this label wherever it appears
export const VAT_NOT_STATED_KO = 'VAT 표기 없음';

export function priceRange(lo: number | null, hi: number | null): string | null {
  if (lo == null) return null;
  if (hi == null || hi === lo) return `${wonShort(lo)} 원`;
  return `${wonShort(lo)}~${wonShort(hi)} 원`;
}
export const BODY_KO: Record<string, string> = { SEDAN: '세단', SUV: 'SUV', COUPE: '쿠페', WAGON: '왜건', CONVERTIBLE: '컨버터블', HATCH: '해치백', PICKUP: '픽업' };
export const FUEL_KO: Record<string, string> = { gasoline: '가솔린', diesel: '디젤', phev: 'PHEV', hev: '하이브리드', ev: '전기' };
export const EDGE_KO: Record<string, string> = { SAME_SEGMENT: '같은 차급', PRICE_NEIGHBOR: '비슷한 가격대', ASPIRATIONAL: '한 단계 위', ALTERNATIVE: '다른 선택지' };
export const modelName = (c: { brand_name: string; brand_name_ko: string | null; model_name: string; model_name_ko: string | null }) => `${c.model_name_ko ?? c.model_name}`;
export const brandName = (c: { brand_name: string; brand_name_ko: string | null }) => c.brand_name_ko ?? c.brand_name;

// Outbound official links. Sources are stored by their normalized URL (dedup key: trailing slash dropped), but some
// official sites answer 404 without it (checked 2026-10-05: every www.audi.co.kr model page). Restore it for those
// hosts only; everything else is linked as stored.
const KEEP_TRAILING_SLASH = ['www.audi.co.kr'];
export function officialLink(url: string): string {
  try {
    const u = new URL(url);
    if (KEEP_TRAILING_SLASH.includes(u.hostname) && !u.pathname.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(u.pathname) && !u.pathname.endsWith('/index')) u.pathname += '/';
    return u.toString();
  } catch { return url; }
}

// track G · G2-2: every official price period of the hub's trims (v_price_history, 0026 keeps each row; never forecast)
export type PricePeriod = { trim_id: string; trim_name: string; price: number; valid_from: string; valid_to: string | null; vat_status: 'INCLUDED_STATED' | 'NOT_STATED'; verified_at: string | null; official_source_url: string | null };
export async function priceHistory(db: SupabaseClient, slug: string): Promise<PricePeriod[]> {
  const { data, error } = await db.from('v_price_history').select('trim_id,trim_name,price,valid_from,valid_to,vat_status,verified_at,official_source_url').eq('generation_slug', slug).order('trim_name').order('valid_from', { ascending: false });
  return error ? [] : ((data ?? []) as PricePeriod[]).map((p) => ({ ...p, price: Number(p.price) }));
}
