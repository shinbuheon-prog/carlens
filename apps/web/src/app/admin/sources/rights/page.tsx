// Rights sheet (D-31, C-04, strategy P0-3): every review source still waiting for a rights decision (status NEW, not
// OFFICIAL) on one screen, grouped by generation, with how far each generation is from the publish gate's source
// floor. The editor opens each link and chooses LINK_ONLY / LICENSED / RESTRICTED per source; nothing is preselected
// and the system never sets rights itself. Confirming calls the same rights endpoint as the Source Inbox (as HUMAN).
import { currentEditor, userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { RightsSheet, type RightsGroup } from './rights-sheet';

type Src = { id: string; status: string; source_type: string; rights_status: string; canonical_url: string; publisher: string | null; country_code: string | null; language: string | null; title: string | null; published_at: string | null; fetch_error: string | null; metadata: { generation_slug?: string } | null };
type Gen = { slug: string; code: string; vehicles: { model_name: string; model_name_ko: string | null; tier: string; brands: { name: string; name_ko: string | null } | null } | null };

export default async function RightsPage() {
  const editor = await currentEditor(await userClient());
  if (!editor) return <main><p className="text-sm">편집자 로그인이 필요합니다.</p></main>;
  const svc = serviceClient();
  const [{ data: srcs }, { data: gens }, { data: cfg }] = await Promise.all([
    svc.from('sources').select('id,status,source_type,rights_status,canonical_url,publisher,country_code,language,title,published_at,fetch_error,metadata').neq('source_type', 'OFFICIAL').order('published_at', { ascending: false, nullsFirst: false }),
    svc.from('generations').select('slug,code,vehicles(model_name,model_name_ko,tier,brands(name,name_ko))'),
    svc.from('app_config').select('key,value').in('key', ['MIN_INDEPENDENT_SOURCES', 'MIN_COUNTRIES']),
  ]);
  const num = (k: string) => Number((cfg ?? []).find((c) => c.key === k)?.value ?? NaN);
  const minSources = num('MIN_INDEPENDENT_SOURCES'), minCountries = num('MIN_COUNTRIES');
  const all = (srcs ?? []) as Src[];
  const gen = new Map(((gens ?? []) as unknown as Gen[]).map((g) => [g.slug, g]));
  const usable = (s: Src) => s.status !== 'NEW' && s.status !== 'ARCHIVED' && ['LINK_ONLY', 'LICENSED', 'OWN'].includes(s.rights_status);
  const slugs = [...new Set(all.filter((s) => s.status === 'NEW').map((s) => s.metadata?.generation_slug ?? ''))];
  const groups: RightsGroup[] = slugs.map((slug) => {
    const g = gen.get(slug);
    const mine = all.filter((s) => (s.metadata?.generation_slug ?? '') === slug);
    const done = mine.filter(usable);
    return {
      slug,
      name: g ? `${g.vehicles?.brands?.name_ko ?? g.vehicles?.brands?.name ?? ''} ${g.vehicles?.model_name_ko ?? g.vehicles?.model_name ?? ''} ${g.code === '현행' ? '' : g.code}`.trim() : '세대 미지정',
      tier: g?.vehicles?.tier ?? '',
      publishers: new Set(done.map((s) => s.publisher).filter(Boolean)).size,
      countries: new Set(done.map((s) => s.country_code).filter(Boolean)).size,
      sources: mine.filter((s) => s.status === 'NEW').map((s) => ({ id: s.id, kind: s.source_type, url: s.canonical_url, publisher: s.publisher, country: s.country_code, language: s.language, title: s.title, date: s.published_at?.slice(0, 10) ?? null, robots: s.fetch_error === 'ROBOTS_DISALLOWED' })),
    };
  }).sort((a, b) => (a.tier === b.tier ? a.name.localeCompare(b.name, 'ko') : a.tier === 'TIER_A' ? -1 : 1));
  const waiting = groups.reduce((n, g) => n + g.sources.length, 0);
  return (
    <main className="flex flex-col gap-4">
      <div>
        <a className="text-xs underline" href="/admin/sources">← Source Inbox</a>
        <h1 className="mt-1 text-xl font-bold">소스 권리 확인 시트</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">
          권리 확인을 기다리는 리뷰 소스 {waiting}건입니다. 링크를 열어 매체의 이용 조건을 보고 소스마다 고르세요. LINK_ONLY는 원문을 옮기지 않고 링크와 요약 근거로만 쓰는 것,
          LICENSED는 이용 허락이 있는 것, RESTRICTED는 쓰지 않는 것입니다. 아무것도 미리 골라 두지 않았습니다. 확정하면 내 이름으로 기록되고 다음 단계(수집)로 넘어갑니다.
        </p>
        <p className="mt-1 text-xs text-neutral-500">게시 조건: 차종마다 독립 출처 {Number.isNaN(minSources) ? '—' : minSources}곳 이상 · {Number.isNaN(minCountries) ? '—' : minCountries}개국 이상(권리 확인을 마친 소스 기준).</p>
      </div>
      <RightsSheet groups={groups} minSources={Number.isNaN(minSources) ? null : minSources} minCountries={Number.isNaN(minCountries) ? null : minCountries} />
    </main>
  );
}
