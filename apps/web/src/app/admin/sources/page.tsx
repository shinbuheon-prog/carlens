// T3.9 Source Inbox: register form, list with status filter, rights confirmation, Ingest, fetch_error + MANUAL_TEXT area.
// Extract is Session 4 (shown disabled). Rows are read with the editor's own client (RLS).
import { userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { SourceForm, SourceActions } from './source-inbox';

const STATUSES = ['NEW', 'RIGHTS_CHECK', 'INGESTED', 'EXTRACTED', 'ARCHIVED'] as const;
export type SourceRow = {
  id: string; status: string; source_type: string; ingestion_method: string; rights_status: string; canonical_url: string;
  publisher: string | null; country_code: string | null; title: string | null; fetch_error: string | null; created_at: string; metadata: { generation_slug?: string } | null;
};

export default async function SourcesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const filter = STATUSES.includes(status as never) ? status : undefined;
  const db = await userClient();
  let q = db.from('sources').select('id,status,source_type,ingestion_method,rights_status,canonical_url,publisher,country_code,title,fetch_error,created_at,metadata').neq('source_type', 'OFFICIAL').order('created_at', { ascending: false }).limit(200);
  if (filter) q = q.eq('status', filter);
  const { data: rows, error } = await q;
  // master data is not editor-readable under RLS; read-only lookup for the generation picker
  const { data: gens } = await serviceClient().from('generations').select('slug,code').order('slug');

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-bold">Source Inbox</h1><a href="/admin/sources/rights" className="rounded border bg-white px-3 py-2 text-sm" data-rights-sheet-link>권리 확인 시트 (차종별 일괄)</a></div>
      <SourceForm generations={(gens ?? []) as { slug: string; code: string }[]} />
      <section aria-labelledby="list-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="list-h" className="mr-2 font-semibold">목록</h2>
          <a href="/admin/sources" aria-current={!filter ? 'page' : undefined} className={`rounded border px-3 py-2 text-sm ${!filter ? 'bg-neutral-900 text-white' : 'bg-white'}`}>전체</a>
          {STATUSES.map((s) => (
            <a key={s} href={`/admin/sources?status=${s}`} aria-current={filter === s ? 'page' : undefined} className={`rounded border px-3 py-2 font-mono text-xs ${filter === s ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{s}</a>
          ))}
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
