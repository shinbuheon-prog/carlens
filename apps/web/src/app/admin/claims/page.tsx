// T4.7 Claim Review: /admin/claims (reviews waiting) and /admin/claims?review=<id> (context + claim table).
import { userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { INGEST } from '../../../../../../config/ingest';
import { ClaimTable, type ClaimRow } from './claim-table';
import { counts, orderForReview, summarize } from '@/lib/claims/review-list';

type ReviewRow = { id: string; status: string; summary: string | null; test_conditions: Record<string, unknown> | null; generation_id: string | null; sources: { id: string; title: string | null; canonical_url: string; publisher: string | null; country_code: string | null; raw_ref: string | null } | null };

export default async function ClaimsPage({ searchParams }: { searchParams: Promise<{ review?: string; source?: string; gen?: string }> }) {
  const sp = await searchParams;
  const db = await userClient();
  // master tables are not editor-readable under RLS (02 §7); read-only lookup on the server
  const { data: genRows } = await serviceClient().from('generations').select('id,code,slug,vehicles(model_name,model_name_ko,brands(name,name_ko))');
  type Gen = { id: string; code: string; slug: string; vehicles: { model_name: string; model_name_ko: string | null; brands: { name: string; name_ko: string | null } | null } | null };
  const gens = (genRows ?? []) as unknown as Gen[];
  // codes are not unique across the catalog (e.g. two G60 lines): chips name the brand and model too
  const genName = (id: string | null) => { const g = gens.find((x) => x.id === id); const v = g?.vehicles; return g ? [v?.brands?.name_ko ?? v?.brands?.name, v?.model_name_ko ?? v?.model_name, g.code].filter(Boolean).join(' ') : '미정'; };
  const genCode = (id: string | null) => (id ? gens.find((g) => g.id === id)?.code ?? null : null);
  let reviewId = sp.review;
  if (!reviewId && sp.source) {
    const { data } = await db.from('reviews').select('id').eq('source_id', sp.source).limit(1).maybeSingle();
    reviewId = (data?.id as string | undefined) ?? undefined;
  }
  if (!reviewId) {
    // all reviews (summary line), then the generation filter (?gen=<slug>, same as Source Inbox) in memory
    const { data } = await db.from('reviews').select('id,status,generation_id,sources(title,canonical_url,publisher),claims(status)').order('extracted_at', { ascending: false, nullsFirst: false }).limit(1000);
    const all = (data ?? []) as unknown as (Omit<ReviewRow, 'summary' | 'test_conditions'> & { claims: { status: string }[] })[];
    const gen = sp.gen && /^[a-z0-9-]{1,80}$/.test(sp.gen) ? gens.find((g) => g.slug === sp.gen) : undefined;
    const rows = orderForReview(gen ? all.filter((r) => r.generation_id === gen.id) : all);
    const genSlug = (id: string | null) => gens.find((g) => g.id === id)?.slug ?? null;
    return (
      <main className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Claim Review</h1>
        <section aria-label="차종별 검수 현황" className="flex flex-wrap items-center gap-2 text-sm">
          <a href="/admin/claims" aria-current={!gen ? 'page' : undefined} className={`rounded border px-3 py-2 ${!gen ? 'bg-neutral-900 text-white' : 'bg-white'}`}>전체 {all.length}</a>
          {summarize(all).map((g) => {
            const slug = genSlug(g.generation_id);
            const on = gen && gen.id === g.generation_id;
            const label = <><strong>{genName(g.generation_id)}</strong> · 리뷰 {g.reviews} · 대기 {g.pending} · 승인 {g.approved} · 거부 {g.rejected}{g.emptyReviews ? <span className="text-amber-700"> · claim 없는 리뷰 {g.emptyReviews}</span> : null}</>;
            return slug
              ? <a key={slug} href={`/admin/claims?gen=${slug}`} data-gen-summary={slug} title={slug} aria-current={on ? 'page' : undefined} className={`rounded border px-3 py-2 tabular-nums ${on ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{label}</a>
              : <span key="none" data-gen-summary="none" className="rounded border bg-white px-3 py-2 tabular-nums">{label}</span>;
          })}
        </section>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">리뷰</th><th className="p-2">세대</th><th className="p-2">리뷰 상태</th><th className="p-2 text-right">검수 대기 / 승인 / 거부</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const c = counts(r);
                return (
                  <tr key={r.id} className="border-t" data-review-id={r.id}>
                    <td className="p-2"><a className="underline" href={`/admin/claims?review=${r.id}`}>{r.sources?.title ?? r.sources?.canonical_url ?? r.id}</a><div className="text-xs text-neutral-500">{r.sources?.publisher}</div></td>
                    <td className="p-2 font-mono text-xs">{genCode(r.generation_id) ?? '미정'}</td>
                    <td className="p-2 font-mono text-xs">{r.status}</td>
                    <td className="p-2 text-right tabular-nums">{r.claims.length ? <>{c.pending} / {c.approved} / {c.rejected}</> : <span className="text-amber-700">claim 없음</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length ? <p className="p-4 text-sm text-neutral-500">{gen ? '이 차종에 추출된 리뷰가 없습니다.' : '추출된 리뷰가 없습니다. Source Inbox에서 Extract를 실행하세요.'}</p> : null}
        </div>
      </main>
    );
  }

  const { data: rv } = await db.from('reviews').select('id,status,summary,test_conditions,generation_id,sources(id,title,canonical_url,publisher,country_code,raw_ref)').eq('id', reviewId).maybeSingle();
  const review = rv as unknown as ReviewRow | null;
  if (!review) return <main><p role="alert">리뷰를 찾을 수 없습니다.</p></main>;
  const { data: cl } = await db.from('claims').select('id,dimension,polarity,intensity,claim_type,paraphrase_ko,original_excerpt,trim_dependent,confidence,status,rejected_reason,claim_evidence(locator_type,locator_value,evidence_url,excerpt)').eq('review_id', review.id).order('created_at');
  // stored paragraphs for the evidence column (private bucket, read on the server only)
  let paras: Record<string, string> = {};
  if (review.sources?.raw_ref) {
    const f = await serviceClient().storage.from(INGEST.RAW_BUCKET).download(review.sources.raw_ref.replace(`${INGEST.RAW_BUCKET}/`, ''));
    if (f.data) paras = Object.fromEntries((JSON.parse(await f.data.text()) as { paragraphs: { n: number; text: string }[] }).paragraphs.map((p) => [String(p.n), p.text]));
  }
  const tc = review.test_conditions ?? {};
  return (
    <main className="flex flex-col gap-4">
      <p className="text-sm"><a className="underline" href="/admin/claims">← 리뷰 목록</a></p>
      <h1 className="text-xl font-bold">{review.sources?.title ?? '리뷰'}</h1>
      <section aria-label="소스 컨텍스트" className="grid gap-2 rounded border bg-white p-4 text-sm sm:grid-cols-2">
        <div><span className="text-neutral-500">원문 </span><a className="break-all text-blue-700 underline" href={review.sources?.canonical_url} target="_blank" rel="noopener noreferrer">{review.sources?.canonical_url}</a></div>
        <div><span className="text-neutral-500">매체·국가 </span>{[review.sources?.publisher, review.sources?.country_code].filter(Boolean).join(' · ')}</div>
        <div><span className="text-neutral-500">세대 </span>{genCode(review.generation_id) ?? '미정'} · <span className="text-neutral-500">리뷰 트림 후보 </span>{String(tc.reviewed_trim_candidate ?? '없음')}</div>
        <div><span className="text-neutral-500">리뷰 상태 </span><span className="font-mono text-xs">{review.status}</span>{tc.entity_confidence != null ? <> · <span className="text-neutral-500">식별 신뢰도 </span>{String(tc.entity_confidence)}</> : null}</div>
        {review.summary ? <p className="sm:col-span-2"><span className="text-neutral-500">요약 </span>{review.summary}</p> : null}
      </section>
      <ClaimTable rows={(cl ?? []) as unknown as ClaimRow[]} paragraphs={paras} />
    </main>
  );
}
