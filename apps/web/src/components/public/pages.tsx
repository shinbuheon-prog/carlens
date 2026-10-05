// Server-rendered bodies of the three public page types (04 §1). The same body renders a published page (anon v_*
// views) and a verified preview (v_*_preview via the service client); the caller decides which client and views.
import type { SupabaseClient } from '@supabase/supabase-js';
import { trimExplained } from '@carlens/consensus';
import { Bar, Grade, KrBadge, Legend, Disclosure, Breadcrumbs } from './bits';
import { CompareView } from './compare-view';
import { ScopeTabs } from './scope-tabs';
import { EvidenceButton, SourceLink, TrackView } from './evidence';
import { TestDriveChecklist, type ChecklistItem } from './checklist';
import { claimsFor, consensusFor, deltasFor, hubsByGeneration, type ConsensusRow, type Hub, type PublicClaim, type PublishedContent, type Views } from '@/lib/public/data';
import { ALL_DIMS, CHECKLIST, DIM_LABEL, EQUIV_LABEL, GLOBAL_DIMS, GRADE_ADVICE, GRADE_LABEL, INSUFFICIENT_ADVICE, STALE_FACT_DAYS_WARN, kstDate, krBadge, siteUrl, won } from '@/lib/public/labels';
import { officialLink } from '@/lib/public/browse';

export const hubName = (h: Hub) => `${h.brand_name_ko ?? h.brand_name} ${h.model_name_ko ?? h.model_name} ${h.generation_code}`;
const lastVerified = (hubs: Hub[]) => hubs.flatMap((h) => h.kr_trims.map((t) => t.verified_at)).filter((x): x is string => !!x).sort().at(-1) ?? null;
const sourceCount = (claims: PublicClaim[]) => new Set(claims.map((c) => c.canonical_url)).size;
const pick = (rows: ConsensusRow[], slug: string, d: string, scope: string) => rows.find((r) => r.generation_slug === slug && r.dimension === d && r.scope === scope) ?? null;
const repClaim = (claims: PublicClaim[], slug: string, d: string, polarity: 'POS' | 'NEG') => claims.find((c) => c.generation_slug === slug && c.dimension === d && c.polarity === polarity);

// published pages count views; previews (contentId null) do not
const cid = (content: PublishedContent, preview: boolean) => (preview ? null : content.content_id);

function ContentSections({ content }: { content: PublishedContent }) {
  const sections = content.body?.sections ?? [];
  if (!sections.length) return null;
  return (
    <section aria-label="요약" className="flex flex-col gap-3 text-[15px] leading-7">
      {sections.map((s) => <p key={s.section_key} data-section={s.section_key}>{s.text}</p>)}
    </section>
  );
}

function ClaimLine({ c, contentId }: { c: PublicClaim | undefined; contentId: string | null }) {
  if (!c) return null;
  return (
    <p className="text-sm">
      {c.paraphrase_ko}{' '}
      <SourceLink href={c.canonical_url} contentId={contentId} className="text-xs text-blue-700 underline">{c.publisher ?? '원문'}{c.country_code ? ` · ${c.country_code}` : ''}</SourceLink>
    </p>
  );
}

export async function CompareBody({ db, v, content, slugs, preview = false }: { db: SupabaseClient; v: Views; content: PublishedContent; slugs: [string, string]; preview?: boolean }) {
  const contentId = cid(content, preview);
  const [hubs, rows, claims, deltas] = await Promise.all([hubsByGeneration(db, v, slugs), consensusFor(db, v, slugs), claimsFor(db, v, slugs), deltasFor(db, v, slugs)]);
  const [ha, hb] = slugs.map((s) => hubs.find((h) => h.generation_slug === s));
  if (!ha || !hb) return <p role="alert">비교할 차량 데이터를 찾을 수 없습니다.</p>;
  const verified = kstDate(lastVerified([ha, hb]));
  const split = rows.filter((r) => r.scope === 'KR_APPLICABLE' && r.grade === 'DISAGREEMENT' && !r.insufficient).sort((x, y) => (y.disagreement_index ?? 0) - (x.disagreement_index ?? 0)).slice(0, 3);
  const url = siteUrl();
  return (
    <article className="flex flex-col gap-6">
      <Breadcrumbs items={[{ name: 'carlens', url: `${url}/` }, { name: `${hubName(ha)} vs ${hubName(hb)}`, url: `${url}${content.canonical_path}` }]} />
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{hubName(ha)} vs {hubName(hb)}</h1>
        <p className="text-sm text-neutral-600" data-header-meta>해외·국내 리뷰 {sourceCount(claims)}편 분석{verified ? `, 마지막 검증 ${verified}` : ''}</p>
      </header>
      <ContentSections content={content} />
      <Legend />
      {contentId ? <TrackView contentId={contentId} pageType="COMPARE" /> : null}
      <CompareView data={{ a: { slug: ha.generation_slug, name: hubName(ha) }, b: { slug: hb.generation_slug, name: hubName(hb) }, rows, claims, contentId }} />
      {split.length ? (
        <section aria-labelledby="split-h" className="flex flex-col gap-3">
          <h2 id="split-h" className="text-lg font-semibold">의견이 갈리는 항목</h2>
          {split.map((r) => (
            <div key={`${r.generation_slug}${r.dimension}`} className="rounded border p-3">
              <p className="text-sm font-medium">{DIM_LABEL[r.dimension]} · {hubName(r.generation_slug === ha.generation_slug ? ha : hb)} · {GRADE_LABEL[r.grade!]} {r.disagreement_index?.toFixed(2)}</p>
              <ClaimLine c={repClaim(claims, r.generation_slug, r.dimension, 'POS')} contentId={contentId} />
              <ClaimLine c={repClaim(claims, r.generation_slug, r.dimension, 'NEG')} contentId={contentId} />
            </div>
          ))}
        </section>
      ) : null}
      {deltas.length ? (
        <section aria-labelledby="delta-h" className="flex flex-col gap-2">
          <h2 id="delta-h" className="text-lg font-semibold">리뷰 차량과 한국 판매 트림의 차이</h2>
          <div className="overflow-x-auto rounded border">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-neutral-50 text-left text-xs text-neutral-600"><tr><th className="p-2">리뷰 차량</th><th className="p-2">한국 트림</th><th className="p-2">관계</th><th className="p-2">차이</th></tr></thead>
              <tbody>{deltas.map((d) => <tr key={`${d.review_trim_name}${d.kr_trim_name}`} className="border-t"><td className="p-2">{d.review_trim_name} ({d.review_market_code})</td><td className="p-2">{d.kr_trim_name}</td><td className="p-2">{EQUIV_LABEL[d.equivalence]}</td><td className="p-2">{d.delta_notes}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      ) : null}
      <Disclosure sources={sourceCount(claims)} />
    </article>
  );
}

function TrimTable({ hub, contentId }: { hub: Hub; contentId: string | null }) {
  return (
    <div className="overflow-x-auto rounded border">
      <table className="w-full text-sm" data-kr-trims>
        <thead className="bg-neutral-50 text-left text-xs text-neutral-600"><tr><th className="p-2">트림</th><th className="hidden p-2 sm:table-cell">파워트레인 · 구동</th><th className="p-2 text-right">가격</th><th className="p-2">확인</th></tr></thead>
        <tbody>
          {hub.kr_trims.map((t) => {
            const days = t.verified_at ? Math.floor((Date.now() - Date.parse(t.verified_at)) / 86_400_000) : null;
            return (
              <tr key={t.trim_id} className="border-t">
                <td className="p-2 font-medium">{t.name}</td>
                <td className="hidden p-2 text-xs sm:table-cell">{t.powertrain?.fuel ?? '-'} · {t.drivetrain ?? '-'}</td>
                <td className="p-2 text-right tabular-nums">{won(t.price) ?? '-'}{t.valid_from ? <div className="text-xs text-neutral-500">{t.valid_from}부터</div> : null}</td>
                <td className="p-2 text-xs">
                  {days === null || days > STALE_FACT_DAYS_WARN ? <span className="rounded bg-amber-100 px-1.5 text-amber-900">확인 필요</span> : <span>{kstDate(t.verified_at)} 확인</span>}
                  {t.official_source_url ? <> · <SourceLink kind="OUTBOUND_CLICK" href={officialLink(t.official_source_url)} contentId={contentId}>공식 가격표</SourceLink></> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!hub.kr_trims.length ? <p className="p-3 text-sm text-neutral-500">한국 트림 정보가 아직 없습니다.</p> : null}
    </div>
  );
}

// embedded: under the browse hub header (Phase 2), which already shows the title, breadcrumbs and the KR price table
export async function HubBody({ db, v, content, hub, preview = false, embedded = false }: { db: SupabaseClient; v: Views; content: PublishedContent; hub: Hub; preview?: boolean; embedded?: boolean }) {
  const slug = hub.generation_slug;
  const contentId = cid(content, preview);
  const [rows, claims, deltas] = await Promise.all([consensusFor(db, v, [slug]), claimsFor(db, v, [slug]), deltasFor(db, v, [slug])]);
  // D-94 checklist: per question, the KR-applicable consensus row, grade copy, up to two approved claims, KR trim deltas
  const checklist: ChecklistItem[] = CHECKLIST.map((c) => {
    const r = c.dimension ? pick(rows, slug, c.dimension, 'KR_APPLICABLE') : null;
    return {
      key: c.key, question: c.question, ask: c.ask, dimension: c.dimension, label: c.dimension ? DIM_LABEL[c.dimension] ?? c.dimension : null,
      row: r ? { pos: r.pos, neu: r.neu, neg: r.neg, review_count: r.review_count, insufficient: r.insufficient } : null,
      advice: !r || r.insufficient ? INSUFFICIENT_ADVICE : GRADE_ADVICE[r.grade ?? ''] ?? INSUFFICIENT_ADVICE,
      claims: c.dimension && r && !r.insufficient ? claims.filter((x) => x.generation_slug === slug && x.dimension === c.dimension).slice(0, 2).map((x) => ({ claim_id: x.claim_id, paraphrase_ko: x.paraphrase_ko, polarity: x.polarity })) : [],
      deltas: c.dimension ? null : deltas.filter((d) => d.generation_slug === slug).map((d) => ({ review: `${d.review_trim_name} (${d.review_market_code})`, kr: d.kr_trim_name, equivalence: EQUIV_LABEL[d.equivalence] ?? d.equivalence, notes: d.delta_notes })),
    };
  });
  const kr = GLOBAL_DIMS.map((d) => pick(rows, slug, d, 'KR_APPLICABLE')).filter((r): r is ConsensusRow => !!r && !r.insufficient);
  const ratio = (r: ConsensusRow, k: 'pos' | 'neg') => r[k] / r.review_count;
  const strengths = [...kr].filter((r) => r.pos > 0).sort((a, b) => ratio(b, 'pos') - ratio(a, 'pos')).slice(0, 3);
  const weaknesses = [...kr].filter((r) => r.neg > 0).sort((a, b) => ratio(b, 'neg') - ratio(a, 'neg')).slice(0, 3);
  const agreed = [...kr].sort((a, b) => (a.disagreement_index ?? 1) - (b.disagreement_index ?? 1))[0];
  const splitMost = [...kr].sort((a, b) => (b.disagreement_index ?? 0) - (a.disagreement_index ?? 0))[0];
  const url = siteUrl();
  const base = `/cars/${hub.brand_slug}/${hub.model_slug}`;
  return (
    <article className="flex flex-col gap-6" id={embedded ? 'review-intelligence' : undefined} data-review-intelligence>
      {!embedded ? <Breadcrumbs items={[{ name: 'carlens', url: `${url}/` }, { name: hubName(hub), url: `${url}${base}` }]} /> : null}
      {!embedded ? (
        <header>
          <h1 className="text-2xl font-bold">{hubName(hub)}</h1>
          <p className="text-sm text-neutral-600">현재 세대 {hub.generation_code}{hub.kr_launch_date ? ` · 한국 출시 ${hub.kr_launch_date}` : ''}</p>
        </header>
      ) : <h2 className="text-xl font-bold">해외·국내 리뷰 분석</h2>}
      <ContentSections content={content} />
      {contentId ? <TrackView contentId={contentId} pageType="VEHICLE_HUB" /> : null}
      {!embedded ? <section aria-labelledby="trim-h" className="flex flex-col gap-2"><h2 id="trim-h" className="text-lg font-semibold">한국 트림 · 공식 가격</h2><TrimTable hub={hub} contentId={contentId} /></section> : null}
      <section aria-labelledby="sum-h" className="flex flex-col gap-3">
        <h2 id="sum-h" className="text-lg font-semibold">리뷰 합의 (한국 판매 트림에 해당하는 리뷰)</h2>
        <Legend />
        <div className="grid gap-2">
          {GLOBAL_DIMS.map((d) => {
            const r = pick(rows, slug, d, 'KR_APPLICABLE');
            const g = pick(rows, slug, d, 'GLOBAL');
            if (!g) return null;
            return (
              <div key={d} className="grid grid-cols-[7rem_1fr] items-center gap-2" data-dim={d}>
                <span className="text-sm">{DIM_LABEL[d]}</span>
                <div className="flex flex-wrap items-center gap-2"><Bar row={r} label={DIM_LABEL[d]!} /><Grade row={r} /><KrBadge badge={krBadge(g.review_count, r?.review_count ?? 0)} /><EvidenceButton dimension={d} claims={claims} contentId={contentId} /></div>
              </div>
            );
          })}
        </div>
        {agreed && splitMost && agreed !== splitMost ? <p className="text-sm">가장 의견이 모인 항목: <b>{DIM_LABEL[agreed.dimension]}</b> · 가장 갈린 항목: <b>{DIM_LABEL[splitMost.dimension]}</b></p> : null}
      </section>
      <TestDriveChecklist items={checklist} claims={claims} contentId={contentId} />
      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="str-h"><h2 id="str-h" className="text-lg font-semibold">긍정 평가가 많은 항목</h2>
          {strengths.map((r) => <div key={r.dimension} className="mt-2"><p className="text-sm font-medium">{DIM_LABEL[r.dimension]} ({r.pos}/{r.review_count})</p><ClaimLine c={repClaim(claims, slug, r.dimension, 'POS')} contentId={contentId} /></div>)}
          {!strengths.length ? <p className="mt-2 text-sm text-neutral-500">리뷰 3편 이상인 항목이 아직 없습니다.</p> : null}
        </section>
        <section aria-labelledby="wk-h"><h2 id="wk-h" className="text-lg font-semibold">아쉬운 평가가 많은 항목</h2>
          {weaknesses.map((r) => <div key={r.dimension} className="mt-2"><p className="text-sm font-medium">{DIM_LABEL[r.dimension]} ({r.neg}/{r.review_count})</p><ClaimLine c={repClaim(claims, slug, r.dimension, 'NEG')} contentId={contentId} /></div>)}
          {!weaknesses.length ? <p className="mt-2 text-sm text-neutral-500">리뷰 3편 이상인 항목이 아직 없습니다.</p> : null}
        </section>
      </div>
      <nav aria-label="관련 페이지" className="flex flex-wrap gap-3 text-sm">
        <a className="underline" href={`${base}/global-reviews`}>해외·국내 리뷰 전체 보기</a>
        <a className="underline" href={`${base}/report`} data-report-link>차량 리포트(한 장 요약)</a>
        {hub.competitor_slugs.map((c) => { const [x, y] = [slug, c].sort(); return <a key={c} className="underline" href={`/compare/${x}-vs-${y}`}>{c.toUpperCase()}와 비교하기</a>; })}
      </nav>
      <Disclosure sources={sourceCount(claims)} />
    </article>
  );
}

function DimensionTable({ rows, slug, scope, claims, contentId }: { rows: ConsensusRow[]; slug: string; scope: 'GLOBAL' | 'KR_APPLICABLE'; claims: PublicClaim[]; contentId: string | null }) {
  const dims = ALL_DIMS.filter((d) => pick(rows, slug, d, 'GLOBAL') || (GLOBAL_DIMS.includes(d)));
  return (
    <table className="w-full text-sm" data-scope-table={scope}>
      <tbody>
        {dims.map((d) => {
          const r = pick(rows, slug, d, scope);
          return (
            <tr key={d} className="border-t" data-dim={d}>
              <th scope="row" className="w-28 p-2 text-left font-medium">{DIM_LABEL[d]}</th>
              <td className="p-2"><div className="flex flex-wrap items-center gap-2"><Bar row={r} label={DIM_LABEL[d]!} /><Grade row={r} />{r?.source_count ? <span className="text-xs text-neutral-500">출처 {r.source_count}</span> : null}<EvidenceButton dimension={d} claims={claims} contentId={contentId} /></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export async function GlobalBody({ db, v, content, hub, preview = false }: { db: SupabaseClient; v: Views; content: PublishedContent; hub: Hub; preview?: boolean }) {
  const slug = hub.generation_slug;
  const contentId = cid(content, preview);
  const [rows, claims] = await Promise.all([consensusFor(db, v, [slug]), claimsFor(db, v, [slug])]);
  const sources = [...new Map(claims.map((c) => [c.canonical_url, c])).values()].sort((a, b) => (a.publisher ?? '').localeCompare(b.publisher ?? ''));
  const disagreements = rows.filter((r) => r.scope === 'GLOBAL' && !r.insufficient && (r.grade === 'SOME_DISAGREEMENT' || r.grade === 'DISAGREEMENT'));
  const explained = disagreements.filter((r) => trimExplained(r));
  const others = disagreements.filter((r) => !trimExplained(r));
  const url = siteUrl();
  const base = `/cars/${hub.brand_slug}/${hub.model_slug}`;
  return (
    <article className="flex flex-col gap-6">
      <Breadcrumbs items={[{ name: 'carlens', url: `${url}/` }, { name: hubName(hub), url: `${url}${base}` }, { name: '해외·국내 리뷰', url: `${url}${content.canonical_path}` }]} />
      <h1 className="text-2xl font-bold">{hubName(hub)} 해외·국내 리뷰</h1>
      <ContentSections content={content} />
      <Legend />
      {contentId ? <TrackView contentId={contentId} pageType="GLOBAL_REVIEWS" /> : null}
      <ScopeTabs kr={<DimensionTable rows={rows} slug={slug} scope="KR_APPLICABLE" claims={claims} contentId={contentId} />} global={<DimensionTable rows={rows} slug={slug} scope="GLOBAL" claims={claims} contentId={contentId} />} />
      <section aria-labelledby="dis-h" className="flex flex-col gap-2">
        <h2 id="dis-h" className="text-lg font-semibold">의견이 갈리는 항목</h2>
        {others.map((r) => <p key={r.dimension} className="text-sm">{DIM_LABEL[r.dimension]} · {GRADE_LABEL[r.grade!]} {r.disagreement_index?.toFixed(2)} (+{r.pos} · {r.neu} · −{r.neg})</p>)}
        {explained.length ? <>
          <h3 className="mt-2 text-sm font-semibold">트림 차이로 설명되는 이견</h3>
          {explained.map((r) => <p key={r.dimension} className="text-sm" data-trim-explained={r.dimension}>{DIM_LABEL[r.dimension]}: 같은 트림을 탄 리뷰끼리는 의견이 같고, 트림에 따라 평가가 다릅니다.</p>)}
        </> : null}
        {!disagreements.length ? <p className="text-sm text-neutral-500">리뷰 3편 이상에서 의견이 갈린 항목이 없습니다.</p> : null}
      </section>
      <section aria-labelledby="rv-h" className="flex flex-col gap-2">
        <h2 id="rv-h" className="text-lg font-semibold">리뷰 출처</h2>
        <div className="overflow-x-auto rounded border">
          <table className="w-full min-w-[640px] text-sm" data-reviewers>
            <thead className="bg-neutral-50 text-left text-xs text-neutral-600"><tr><th className="p-2">매체</th><th className="p-2">국가</th><th className="p-2">리뷰 트림</th><th className="p-2">한국 트림과의 관계</th><th className="p-2">원문</th></tr></thead>
            <tbody>{sources.map((s) => <tr key={s.canonical_url} className="border-t"><td className="p-2">{s.publisher ?? '-'}</td><td className="p-2">{s.country_code ?? '-'}</td><td className="p-2">{s.reviewed_trim_name ?? '-'}</td><td className="p-2">{s.mapping_equivalence ? EQUIV_LABEL[s.mapping_equivalence] : '-'}</td><td className="p-2"><SourceLink href={s.canonical_url} contentId={contentId}>원문 보기</SourceLink></td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <Disclosure sources={sources.length} />
    </article>
  );
}
