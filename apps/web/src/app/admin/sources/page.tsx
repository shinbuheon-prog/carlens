// T3.9 Source Inbox: register form, list with status filter, rights confirmation, Ingest, fetch_error + MANUAL_TEXT area.
// Extract is Session 4 (shown disabled). Rows are read with the editor's own client (RLS).
import { userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { SourceForm, SourceActions } from './source-inbox';
import { readiness, type ReadinessSource } from '@/lib/sources/readiness';

const STATUSES = ['NEW', 'RIGHTS_CHECK', 'INGESTED', 'EXTRACTED', 'ARCHIVED'] as const;
export type SourceRow = {
  id: string; status: string; source_type: string; ingestion_method: string; rights_status: string; canonical_url: string;
  publisher: string | null; country_code: string | null; title: string | null; fetch_error: string | null; created_at: string; metadata: { generation_slug?: string } | null;
};

export default async function SourcesPage({ searchParams }: { searchParams: Promise<{ status?: string; gen?: string }> }) {
  const { status, gen: genParam } = await searchParams;
  const filter = STATUSES.includes(status as never) ? status : undefined;
  const gen = genParam && /^[a-z0-9-]{1,80}$/.test(genParam) ? genParam : undefined;
  const href = (o: { status?: string; gen?: string }) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v) as [string, string][]); return `/admin/sources${p.size ? `?${p}` : ''}`; };
  const db = await userClient();
  let q = db.from('sources').select('id,status,source_type,ingestion_method,rights_status,canonical_url,publisher,country_code,title,fetch_error,created_at,metadata').neq('source_type', 'OFFICIAL').order('created_at', { ascending: false }).limit(200);
  if (filter) q = q.eq('status', filter);
  if (gen) q = q.eq('metadata->>generation_slug', gen);
  const { data: rows, error } = await q;
  // master data is not editor-readable under RLS; read-only lookup for the generation picker and the readiness names
  const svc = serviceClient();
  const [{ data: gens }, { data: all }, { data: cfg }] = await Promise.all([
    svc.from('generations').select('slug,code,vehicles(model_name,model_name_ko,tier,brands(name,name_ko))').order('slug'),
    db.from('sources').select('status,source_type,ingestion_method,rights_status,publisher,country_code,metadata').neq('source_type', 'OFFICIAL'),
    svc.from('app_config').select('key,value').in('key', ['MIN_INDEPENDENT_SOURCES', 'MIN_COUNTRIES']),
  ]);
  const num = (k: string) => { const v = Number((cfg ?? []).find((c) => c.key === k)?.value ?? NaN); return Number.isNaN(v) ? null : v; };
  const minSources = num('MIN_INDEPENDENT_SOURCES'), minCountries = num('MIN_COUNTRIES');
  type G = { slug: string; code: string; vehicles: { model_name: string; model_name_ko: string | null; tier: string; brands: { name: string; name_ko: string | null } | null } | null };
  const gmap = new Map(((gens ?? []) as unknown as G[]).map((g) => [g.slug, g]));
  const gname = (slug: string) => { const g = gmap.get(slug); return g ? `${g.vehicles?.brands?.name_ko ?? g.vehicles?.brands?.name ?? ''} ${g.vehicles?.model_name_ko ?? g.vehicles?.model_name ?? ''}${g.code === '현행' ? '' : ` ${g.code}`}`.trim() : slug || '세대 미지정'; };
  const ready = readiness((all ?? []) as ReadinessSource[], minSources, minCountries)
    .sort((a, b) => { const ta = gmap.get(a.slug)?.vehicles?.tier === 'TIER_A', tb = gmap.get(b.slug)?.vehicles?.tier === 'TIER_A'; return ta === tb ? b.usable - a.usable : ta ? -1 : 1; });

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-bold">Source Inbox</h1><a href="/admin/sources/rights" className="rounded border bg-white px-3 py-2 text-sm" data-rights-sheet-link>권리 확인 시트 (차종별 일괄)</a></div>
      <SourceForm generations={(gens ?? []) as { slug: string; code: string }[]} />
      <section aria-labelledby="ready-h" className="flex flex-col gap-2" data-source-readiness>
        <h2 id="ready-h" className="font-semibold">차종별 소스 현황</h2>
        <p className="max-w-3xl text-xs text-neutral-600">게시 조건: 차종마다 서로 다른 매체(독립 출처) {minSources ?? '—'}곳 이상 · {minCountries ?? '—'}개국 이상. 권리를 LINK_ONLY·LICENSED로 확정한 소스만 셉니다(권리 확인 시트와 같은 기준). 차종 이름을 누르면 아래 목록이 그 차종만 보입니다.</p>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">차종</th><th className="p-2 text-right">쓸 수 있는 소스</th><th className="p-2 text-right">독립 매체</th><th className="p-2 text-right">나라</th><th className="p-2 text-right">기사 · 영상</th><th className="p-2 text-right">수집 완료</th><th className="p-2 text-right">시청 노트 남음</th><th className="p-2 text-right">권리 대기</th><th className="p-2">게시 조건</th></tr></thead>
            <tbody>
              {ready.map((r) => (
                <tr key={r.slug || 'none'} className={`border-t ${gen === r.slug ? 'bg-amber-50' : ''}`} data-ready={r.slug} data-meets={r.meetsFloor ? 'yes' : 'no'}>
                  <td className="p-2">{r.slug ? <a className="underline" href={href({ status: filter, gen: r.slug })}>{gname(r.slug)}</a> : gname(r.slug)} <span className="font-mono text-xs text-neutral-500">{r.slug}</span></td>
                  <td className="p-2 text-right tabular-nums">{r.usable} / {r.total}</td>
                  <td className="p-2 text-right tabular-nums">{r.publishers}</td>
                  <td className="p-2 text-right tabular-nums">{r.countries}</td>
                  <td className="p-2 text-right tabular-nums">{r.articles} · {r.videos}</td>
                  <td className="p-2 text-right tabular-nums">{r.collected}</td>
                  <td className="p-2 text-right tabular-nums">{r.notesToWrite}</td>
                  <td className="p-2 text-right tabular-nums">{r.waitingRights}</td>
                  <td className="p-2">{r.meetsFloor ? '충족' : `부족 (매체 ${Math.max(0, (minSources ?? 0) - r.publishers)}곳 · 나라 ${Math.max(0, (minCountries ?? 0) - r.countries)}개 더)`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-labelledby="list-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="list-h" className="mr-2 font-semibold">목록</h2>
          <a href={href({ gen })} aria-current={!filter ? 'page' : undefined} className={`rounded border px-3 py-2 text-sm ${!filter ? 'bg-neutral-900 text-white' : 'bg-white'}`}>전체</a>
          {STATUSES.map((s) => (
            <a key={s} href={href({ status: s, gen })} aria-current={filter === s ? 'page' : undefined} className={`rounded border px-3 py-2 font-mono text-xs ${filter === s ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{s}</a>
          ))}
          {gen ? <span className="ml-2 text-sm" data-gen-filter={gen}>차종: <strong>{gname(gen)}</strong> <a className="ml-1 underline" href={href({ status: filter })}>차종 필터 해제</a></span> : null}
        </div>
        {error ? <p role="alert" className="text-sm text-red-700">목록을 읽지 못했습니다: {error.message}</p> : null}
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600">
              <tr><th className="p-2">상태</th><th className="p-2">소스</th><th className="p-2">유형 · 방식</th><th className="p-2">권리</th><th className="p-2">작업</th></tr>
            </thead>
            <tbody>
              {(rows as SourceRow[] | null ?? []).map((r) => (
                <tr key={r.id} className="border-t align-top" data-source-id={r.id} data-status={r.status}>
                  <td className="p-2 font-mono text-xs">{r.status}</td>
                  <td className="p-2">
                    <div className="font-medium">{r.title ?? '(제목 없음)'}</div>
                    <a className="break-all text-xs text-blue-700 underline" href={r.canonical_url} target="_blank" rel="noopener noreferrer">{r.canonical_url}</a>
                    <div className="text-xs text-neutral-500">{[r.publisher, r.country_code, r.metadata?.generation_slug].filter(Boolean).join(' · ')}</div>
                    {r.fetch_error ? <div role="note" className="mt-1 rounded bg-amber-50 p-2 text-xs text-amber-900" data-fetch-error>수집 실패: {r.fetch_error}{r.fetch_error.startsWith('ROBOTS_DISALLOWED') ? ' · LINK_ONLY 권장 (권리 판단은 사람이)' : ''}</div> : null}
                  </td>
                  <td className="p-2 font-mono text-xs">{r.source_type}<br />{r.ingestion_method}</td>
                  <td className="p-2 font-mono text-xs">{r.rights_status}</td>
                  <td className="p-2"><SourceActions row={r} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows?.length ? <p className="p-4 text-sm text-neutral-500">소스가 없습니다. 위 양식으로 등록하세요.</p> : null}
        </div>
      </section>
    </main>
  );
}
