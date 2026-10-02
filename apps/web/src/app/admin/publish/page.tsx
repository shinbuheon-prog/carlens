// T9.6 Publish Queue (04 §2): 11-state board, content cards (page_type, generations, version, hash), preview link,
// publish_gate_report with failure reasons, transition buttons, approve button (gate + REVIEW_REQUIRED + ADMIN only),
// approval history. Reads on the server; every write goes through /api/v1/admin/*.
import { userClient, currentEditor } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { gateReport } from '@/lib/content/service';
import { ContentActions, NewDraftForm } from './actions';

const STATES = ['IDEA', 'INGESTED', 'DRAFT', 'FACT_CHECK', 'RIGHTS_CHECK', 'REVIEW_REQUIRED', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'UPDATE_REQUIRED', 'ARCHIVED'] as const;
const STATE_KO: Record<string, string> = { IDEA: '아이디어', INGESTED: '수집됨', DRAFT: '초안', FACT_CHECK: '인용 검사', RIGHTS_CHECK: '권리 확인', REVIEW_REQUIRED: '승인 대기', APPROVED: '승인됨', SCHEDULED: '예약', PUBLISHED: '게시됨', UPDATE_REQUIRED: '갱신 필요', ARCHIVED: '보관' };
const TYPE_KO: Record<string, string> = { VEHICLE_HUB: '차량 허브', GLOBAL_REVIEWS: '해외·국내 리뷰', COMPARE: '비교' };
const CHECK_KO: Record<string, string> = { CLAIMS_APPROVED: '인용 claim 전부 승인', EVIDENCE: '근거(evidence) 연결', RIGHTS: '출처 권리', NO_CONFLICT: '충돌 claim 없음', KR_DELTA: '국내 트림 차이 섹션', MAPPING: '트림 매핑 100%', INDEPENDENT_SOURCES: '독립 출처 수', COUNTRIES: '국가 수', FACT_VERIFIED: 'FACT 검증 비율', FRESHNESS: '국내 트림 검증일', APPROVAL_HASH: '승인 해시' };
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '—');

type Content = { id: string; page_type: string; generation_ids: string[]; canonical_path: string; title: string | null; status: string; version: number; updated_at: string; published_at: string | null; preview_token: string | null };

export default async function PublishQueuePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id: selectedId } = await searchParams;
  const user = await userClient();
  const editor = await currentEditor(user);
  const svc = serviceClient();
  const [{ data: rows }, { data: gens }] = await Promise.all([
    svc.from('contents').select('id,page_type,generation_ids,canonical_path,title,status,version,updated_at,published_at,preview_token').order('updated_at', { ascending: false }).limit(200),
    svc.from('generations').select('id,slug,code').order('slug'),
  ]);
  const contents = (rows ?? []) as Content[];
  const genOf = (ids: string[]) => ids.map((i) => (gens ?? []).find((g) => g.id === i)?.code ?? i.slice(0, 8)).join(' vs ');
  const selected = contents.find((c) => c.id === selectedId) ?? null;

  let report: Awaited<ReturnType<typeof gateReport>> | null = null;
  let hash: string | null = null;
  let history: { decision: string; entity_version: number; entity_hash: string; note: string | null; created_at: string; email: string | null }[] = [];
  let runs: { to_state: string | null; actor_type: string; status: string; error: string | null; started_at: string }[] = [];
  if (selected) {
    report = await gateReport(user, selected.id).catch(() => null);
    const [{ data: h }, { data: ap }, { data: wr }] = await Promise.all([
      svc.rpc('content_hash', { p_content_id: selected.id }),
      svc.from('approvals').select('decision,entity_version,entity_hash,note,created_at,users(display_name)').eq('entity_type', 'content').eq('entity_id', selected.id).order('created_at', { ascending: false }),
      svc.from('workflow_runs').select('to_state,actor_type,status,error,started_at').eq('entity_type', 'content').eq('entity_id', selected.id).order('started_at', { ascending: false }).limit(12),
    ]);
    hash = (h as string | null) ?? null;
    history = ((ap ?? []) as unknown as { decision: string; entity_version: number; entity_hash: string; note: string | null; created_at: string; users: { display_name: string | null } | null }[]).map((a) => ({ ...a, email: a.users?.display_name ?? null }));
    runs = (wr ?? []) as typeof runs;
  }
  const isAdmin = editor?.role === 'ADMIN';
  const canApprove = !!selected && selected.status === 'REVIEW_REQUIRED' && !!report?.pre_approval_passed && isAdmin;

  const card = (c: Content) => (
    <a key={c.id} href={`/admin/publish?id=${c.id}`} data-content={c.id} aria-current={c.id === selectedId ? 'true' : undefined}
      className={`block min-w-0 break-words rounded border p-1.5 ${c.id === selectedId ? 'border-neutral-900 bg-neutral-100' : 'hover:bg-neutral-50'}`}>
      <div className="font-medium">{TYPE_KO[c.page_type]}</div>
      <div>{genOf(c.generation_ids)}</div>
      <div className="text-neutral-500">v{c.version}</div>
    </a>
  );

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-bold">Publish Queue</h1>
        <span className="text-sm text-neutral-600">초안 → 인용 검사 → 권리 확인 → 승인(ADMIN) → 게시. 상태를 건너뛰지 않습니다.</span>
      </div>
      <NewDraftForm generations={(gens ?? []).map((g) => ({ slug: g.slug as string, code: g.code as string }))} />

      <section aria-labelledby="board-h">
        <h2 id="board-h" className="mb-2 font-semibold">상태 보드</h2>
        {/* desktop: 11 columns side by side; mobile: one row per state (empty states collapse to a line) */}
        <div className="hidden rounded border bg-white md:block">
          <div className="grid grid-cols-11 divide-x text-[11px]" data-board>
            {STATES.map((s) => {
              const list = contents.filter((c) => c.status === s);
              return (
                <div key={s} className="flex min-h-40 min-w-0 flex-col gap-1.5 p-1.5" data-state={s}>
                  <h3 className="font-semibold leading-tight text-neutral-600">{STATE_KO[s]} <span className="tabular-nums">{list.length}</span><div className="truncate font-mono text-[9px] font-normal text-neutral-400">{s}</div></h3>
                  {list.map((c) => card(c))}
                </div>
              );
            })}
          </div>
        </div>
        <ul className="flex flex-col divide-y rounded border bg-white text-sm md:hidden" aria-label="상태별 콘텐츠">
          {STATES.map((s) => {
            const list = contents.filter((c) => c.status === s);
            return (
              <li key={s} className="p-2">
                <div className={list.length ? 'mb-1 font-semibold' : 'text-neutral-400'}>{STATE_KO[s]} <span className="tabular-nums">{list.length}</span> <span className="font-mono text-[10px] font-normal">{s}</span></div>
                {list.length ? <div className="grid grid-cols-2 gap-1.5 text-xs">{list.map((c) => card(c))}</div> : null}
              </li>
            );
          })}
        </ul>
      </section>

      {selected ? (
        <section aria-labelledby="detail-h" className="flex flex-col gap-4 rounded border bg-white p-4" data-detail={selected.id}>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 id="detail-h" className="text-lg font-semibold">{selected.title ?? selected.canonical_path}</h2>
            <span className="rounded bg-neutral-900 px-2 py-0.5 text-xs text-white" data-status>{selected.status}</span>
          </div>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-neutral-500">유형 · 세대</dt><dd>{TYPE_KO[selected.page_type]} · {genOf(selected.generation_ids)}</dd>
            <dt className="text-neutral-500">공개 경로</dt><dd className="font-mono text-xs">{selected.canonical_path}</dd>
            <dt className="text-neutral-500">버전 · 해시</dt><dd className="break-all font-mono text-xs">v{selected.version} · {hash ?? '—'}</dd>
            <dt className="text-neutral-500">수정 · 게시</dt><dd>{fmt(selected.updated_at)} · {fmt(selected.published_at)}</dd>
          </dl>
          <ContentActions id={selected.id} status={selected.status} path={selected.canonical_path} isAdmin={isAdmin} canApprove={canApprove} />

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-1 font-semibold">게시 게이트</h3>
              {report ? (
                <>
                  <p className="mb-2 text-sm" data-gate={report.passed ? 'pass' : 'fail'}>
                    {report.passed ? '모든 조건 충족' : report.pre_approval_passed ? '승인만 남음' : '미충족 조건이 있습니다'}
                  </p>
                  <ul className="flex flex-col gap-1 text-sm" aria-label="게이트 항목">
                    {report.checks.map((c, i) => (
                      <li key={`${c.key}-${i}`} data-check={c.key} data-passed={c.passed} className={c.passed ? 'text-neutral-700' : 'font-medium text-red-700'}>
                        {c.passed ? '✓' : '✗'} {CHECK_KO[c.key] ?? c.key}
                        {!c.passed && c.reason ? <span className="ml-1 font-mono text-xs">{c.reason}</span> : null}
                        {c.actual !== undefined && c.required !== undefined ? <span className="ml-1 text-xs text-neutral-500">({String(c.actual)} / 기준 {String(c.required)})</span> : null}
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="text-sm text-neutral-500">게이트 리포트를 읽지 못했습니다.</p>}
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="mb-1 font-semibold">승인 이력</h3>
                {history.length ? (
                  <ul className="flex flex-col gap-1 text-sm" data-approvals>
                    {history.map((a, i) => (
                      <li key={i}>{a.decision === 'APPROVE' ? '승인' : '반려'} · v{a.entity_version} · {a.email ?? '—'} · {fmt(a.created_at)}
                        <div className="break-all font-mono text-[10px] text-neutral-500">{a.entity_hash}{hash && a.entity_hash !== hash ? ' (현재 본문과 다름)' : ''}</div>
                        {a.note ? <div className="text-xs">{a.note}</div> : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-neutral-500">아직 없습니다.</p>}
              </div>
              <div>
                <h3 className="mb-1 font-semibold">최근 작업 기록</h3>
                <ul className="flex flex-col gap-0.5 text-xs">
                  {runs.map((r, i) => <li key={i}>{fmt(r.started_at)} · {r.actor_type} · {r.to_state ?? '—'} · <span className={r.status === 'SUCCEEDED' ? '' : 'text-red-700'}>{r.status}</span>{r.error ? ` · ${r.error.slice(0, 120)}` : ''}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </section>
      ) : <p className="text-sm text-neutral-500">카드를 고르면 게이트 리포트와 승인 이력이 보입니다.</p>}
    </main>
  );
}
