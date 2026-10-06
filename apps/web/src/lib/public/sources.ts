// "참고한 출처" (00 D-117 PUBLIC_SOURCE_LIST): reads only v_public_sources (rights confirmed as link-only or licensed,
// link check passed) and, to decide whether the page exists at all, v_published_contents. Related cars are named from
// the listed browse cards. No ranking: rows are ordered by date, newest first.
import type { SupabaseClient } from '@supabase/supabase-js';
import { cardsBySlug } from './browse';

export const SOURCES_CONTACT_EMAIL = 'carlens.partners@gmail.com';

export type PublicSource = { publisher: string | null; title: string | null; country_code: string | null; published_on: string | null; url: string; generation_slug: string | null };
export type SourceRow = PublicSource & { car_label: string | null };
export type SourceFilters = { car: string | null; country: string | null };

const COUNTRY_KO: Record<string, string> = { KR: '한국', US: '미국', GB: '영국', DE: '독일', JP: '일본', FR: '프랑스', IT: '이탈리아', CA: '캐나다', AU: '호주', CN: '중국', SE: '스웨덴', NL: '네덜란드' };
export const countryLabel = (code: string | null): string => (code ? (COUNTRY_KO[code.toUpperCase()] ?? code.toUpperCase()) : '국가 미상');

// only http(s) links are shown as links
export const safeHref = (url: string): string | null => (/^https?:\/\//i.test(url) ? url : null);

export async function hasPublishedContent(db: SupabaseClient): Promise<boolean> {
  const { count, error } = await db.from('v_published_contents').select('content_id', { count: 'exact', head: true });
  if (error) throw new Error(`published contents: ${error.message}`);
  return (count ?? 0) > 0;
}

export async function publicSources(db: SupabaseClient): Promise<SourceRow[]> {
  const { data, error } = await db.from('v_public_sources').select('publisher,title,country_code,published_on,url,generation_slug');
  if (error) throw new Error(`public sources: ${error.message}`);
  const list = (data ?? []) as PublicSource[];
  const slugs = [...new Set(list.map((s) => s.generation_slug).filter((s): s is string => !!s))];
  const cars = new Map((await cardsBySlug(db, slugs).catch(() => [])).map((c) => [c.generation_slug, `${c.brand_name_ko ?? c.brand_name} ${c.model_name_ko ?? c.model_name} ${c.generation_code}`.trim()]));
  return list
    .map((s) => ({ ...s, car_label: s.generation_slug ? (cars.get(s.generation_slug) ?? null) : null }))
    .sort((a, b) => (b.published_on ?? '').localeCompare(a.published_on ?? '') || (a.publisher ?? '').localeCompare(b.publisher ?? '', 'ko') || a.url.localeCompare(b.url));
}

export function filterSources(rows: SourceRow[], f: SourceFilters): SourceRow[] {
  return rows.filter((r) => (!f.car || r.generation_slug === f.car) && (!f.country || (r.country_code ?? '').toUpperCase() === f.country));
}

export function filterOptions(rows: SourceRow[]): { cars: { slug: string; label: string }[]; countries: { code: string; label: string }[] } {
  const cars = new Map<string, string>();
  const countries = new Set<string>();
  for (const r of rows) {
    if (r.generation_slug && r.car_label) cars.set(r.generation_slug, r.car_label);
    if (r.country_code) countries.add(r.country_code.toUpperCase());
  }
  return {
    cars: [...cars].map(([slug, label]) => ({ slug, label })).sort((a, b) => a.label.localeCompare(b.label, 'ko')),
    countries: [...countries].map((code) => ({ code, label: countryLabel(code) })).sort((a, b) => a.label.localeCompare(b.label, 'ko')),
  };
}

// G1-5b "이 분석에 쓴 출처": the public sources (D-117 rules) whose approved claims feed this generation's published
// analysis — the intersection of v_public_sources and the original links in v_claim_public. A source that is in one view
// but not the other is not shown (e.g. RESTRICTED, link check failed, or no approved claim used).
export function pickAnalysisSources(publicRows: PublicSource[], claimUrls: string[]): PublicSource[] {
  const used = new Set(claimUrls);
  const seen = new Set<string>();
  return publicRows
    .filter((s) => used.has(s.url) && !seen.has(s.url) && seen.add(s.url))
    .sort((a, b) => (b.published_on ?? '').localeCompare(a.published_on ?? '') || (a.publisher ?? '').localeCompare(b.publisher ?? '', 'ko') || a.url.localeCompare(b.url));
}

export async function analysisSources(db: SupabaseClient, slug: string): Promise<PublicSource[]> {
  const { data: claims, error: ce } = await db.from('v_claim_public').select('canonical_url').eq('generation_slug', slug);
  if (ce) throw new Error(`analysis sources (claims): ${ce.message}`);
  const urls = [...new Set(((claims ?? []) as { canonical_url: string }[]).map((c) => c.canonical_url))];
  if (!urls.length) return [];
  const { data, error } = await db.from('v_public_sources').select('publisher,title,country_code,published_on,url,generation_slug').in('url', urls);
  if (error) throw new Error(`analysis sources: ${error.message}`);
  return pickAnalysisSources((data ?? []) as PublicSource[], urls);
}
