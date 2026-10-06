// Source Inbox readiness (track G · G0-1/G0-2): per generation, how far the review sources are from the publish gate's
// source floor — counted the same way as the rights sheet: a source is usable once a person confirmed LINK_ONLY /
// LICENSED / OWN and it is not NEW or ARCHIVED; "independent" = distinct publishers. Pure: no DB, no decisions.
export type ReadinessSource = { status: string; source_type: string; ingestion_method: string; rights_status: string; publisher: string | null; country_code: string | null; metadata: { generation_slug?: string } | null };
export type Readiness = { slug: string; total: number; waitingRights: number; usable: number; publishers: number; countries: number; articles: number; videos: number; collected: number; notesToWrite: number; meetsFloor: boolean };

export const isUsable = (s: ReadinessSource) => s.status !== 'NEW' && s.status !== 'ARCHIVED' && ['LINK_ONLY', 'LICENSED', 'OWN'].includes(s.rights_status);
const COLLECTED = ['INGESTED', 'EXTRACTED'];

export function readiness(sources: ReadinessSource[], minSources: number | null, minCountries: number | null): Readiness[] {
  const by = new Map<string, ReadinessSource[]>();
  for (const s of sources) {
    const slug = s.metadata?.generation_slug ?? '';
    by.set(slug, [...(by.get(slug) ?? []), s]);
  }
  return [...by.entries()].map(([slug, mine]) => {
    const ok = mine.filter(isUsable);
    const publishers = new Set(ok.map((s) => s.publisher).filter(Boolean)).size;
    const countries = new Set(ok.map((s) => s.country_code).filter(Boolean)).size;
    return {
      slug, total: mine.length,
      waitingRights: mine.filter((s) => s.status === 'NEW').length,
      usable: ok.length, publishers, countries,
      articles: ok.filter((s) => s.source_type === 'ARTICLE').length,
      videos: ok.filter((s) => s.source_type === 'VIDEO').length,
      collected: ok.filter((s) => COLLECTED.includes(s.status)).length,
      notesToWrite: ok.filter((s) => s.status === 'RIGHTS_CHECK' && s.ingestion_method === 'MANUAL_NOTE').length,
      meetsFloor: minSources != null && minCountries != null && publishers >= minSources && countries >= minCountries,
    };
  });
}
