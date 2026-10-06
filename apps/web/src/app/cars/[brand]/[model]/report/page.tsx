// /cars/{brand}/{model}/report — vehicle report (docs/strategy/vehicle_report_template.md, B type). Published review
// intelligence only; every number comes from the public views and the copy is fixed (labels.ts). No score, rank,
// winner or recommendation; the profile is a fixed rule (00 D-95).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Bar, Grade, KrBadge, Legend } from '@/components/public/bits';
import { anonClient, claimsFor, consensusFor, deltasFor, hubByModel, publishedContent, PUBLIC_VIEWS } from '@/lib/public/data';
import { browseHubByModel, priceRange } from '@/lib/public/browse';
import { DIM_LABEL, EQUIV_LABEL, GLOBAL_DIMS, GRADE_ADVICE, TEST_DRIVE_ASK, consensusProfile, krBadge } from '@/lib/public/labels';
import { pageMetadata } from '@/lib/public/route-meta';
import { AnalysisSources } from '@/components/public/analysis-sources';
import { analysisSources } from '@/lib/public/sources';

export const revalidate = 3600;
type P = { params: Promise<{ brand: string; model: string }> };

async function load(brand: string, model: string) {
  const db = anonClient();
  const [content, hub, browse] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}`), hubByModel(db, PUBLIC_VIEWS, brand, model), browseHubByModel(db, brand, model)]);
  if (!content || content.page_type !== 'VEHICLE_HUB' || !hub) return null;
  const slug = hub.generation_slug;
  const [rows, claims, deltas, sources] = await Promise.all([consensusFor(db, PUBLIC_VIEWS, [slug]), claimsFor(db, PUBLIC_VIEWS, [slug]), deltasFor(db, PUBLIC_VIEWS, [slug]), analysisSources(db, slug)]);
  return { hub, browse, rows, claims, sources, deltas: deltas.filter((x) => x.generation_slug === slug) };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { brand, model } = await params;
  const d = await load(brand, model);
  if (!d) return { title: 'carlens', robots: { index: false } };
  const name = `${d.hub.brand_name_ko ?? d.hub.brand_name} ${d.hub.model_name_ko ?? d.hub.model_name}`;
  return pageMetadata(`${name} 차량 리포트`, `${name}의 해외·국내 리뷰 합의, 국내 트림 차이, 시승 때 확인할 점을 한 장에 정리했습니다.`, `/cars/${brand}/${model}/report`, false);
}

export default async function ReportPage({ params }: P) {
  const { brand, model } = await params;
  const d = await load(brand, model);
  if (!d) notFound();
  const { hub, browse, rows, claims, sources, deltas } = d;
  const name = `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name} (${hub.generation_code})`;
  const g = GLOBAL_DIMS.map((dim) => ({
    dim,
    global: rows.find((r) => r.dimension === dim && r.scope === 'GLOBAL') ?? null,
    kr: rows.find((r) => r.dimension === dim && r.scope === 'KR_APPLICABLE') ?? null,
  })).filter((x) => x.global);
  const globals = g.map((x) => x.global!);
  const profile = consensusProfile(globals);
  const agree = globals.filter((r) => !r.insufficient && r.grade === 'AGREEMENT');
  const split = globals.filter((r) => !r.insufficient && r.grade === 'DISAGREEMENT');
  const some = globals.filter((r) => !r.insufficient && r.grade === 'SOME_DISAGREEMENT');
  const thin = globals.filter((r) => r.insufficient);
  const reviews = Math.max(0, ...globals.map((r) => r.review_count));
  const countries = new Set(claims.map((c) => c.country_code).filter(Boolean)).size;
  const asOf = globals.map((r) => r.as_of).sort().at(-1)?.slice(0, 10) ?? '';
  const prices = browse?.kr_trims.map((t) => t.price) ?? [];
  const range = prices.length ? priceRange(Math.min(...prices), Math.max(...prices)) : null;
  const checks = [...split, ...some].map((r) => ({ r, ask: TEST_DRIVE_ASK[r.dimension] ?? '' }));
  const base = `/cars/${brand}/${model}`;
  const sec = 'flex flex-col gap-2 border-t border-[var(--cl-line)] pt-5';
  const facts: [string, string][] = [['국내 공식 가격', range ?? '가격 확인 전'], ['리뷰 · 국가', `${reviews}편 · ${countries}개국`], ['의견이 모인 항목', `${agree.length}개`], ['의견이 갈린 항목', `${split.length}개`]];
  const pill = 'rounded-full border border-[var(--cl-line)] bg-white px-4 py-2';
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8" data-vehicle-report>
      <header className="flex flex-col gap-1">
        <a href={base} className="text-xs underline">← {name}</a>
        <h1 className="text-2xl font-bold tracking-tight">{name} 차량 리포트</h1>
        <p className="text-sm text-[var(--cl-ink-2)]">이 차 한 대를 해외·국내 리뷰 합의와 국내 판매 정보로 정리한 문서입니다. 기준일 {asOf} · 리뷰 {reviews}편 · {countries}개국.</p>
      </header>

      <section className={sec} aria-labelledby="r1">
        <h2 id="r1" className="text-lg font-semibold">01 요약</h2>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--cl-line)] bg-[var(--cl-line)] sm:grid-cols-4" data-report-facts>
          {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-0.5 bg-white p-3"><dt className="text-xs text-[var(--cl-muted)]">{k}</dt><dd className="cl-num text-base font-semibold">{v}</dd></div>)}
        </dl>
      </section>

      <section className={sec} aria-labelledby="r2">
        <h2 id="r2" className="text-lg font-semibold">02 항목별 리뷰 합의</h2>
        <Legend />
        <div className="grid gap-2">
          {g.map((x) => (
            <div key={x.dim} className="grid grid-cols-[7rem_1fr] items-center gap-2" data-dim={x.dim}>
              <span className="text-sm">{DIM_LABEL[x.dim]}</span>
              <div className="flex flex-wrap items-center gap-2"><Bar row={x.global} label={DIM_LABEL[x.dim]!} /><Grade row={x.global} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className={sec} aria-labelledby="r3">
        <h2 id="r3" className="text-lg font-semibold">03 합의 프로필</h2>
        {profile
          ? <p className="text-sm" data-profile={profile.key}><b>{profile.label}</b> — {profile.rule}. 항목별 이견 등급으로 정해지는 고정 규칙이며, 차의 좋고 나쁨이 아니라 리뷰어들의 평가가 얼마나 비슷한지를 뜻합니다.</p>
          : <p className="text-sm text-[var(--cl-muted)]" data-profile="NONE">리뷰가 부족한 항목이 절반을 넘어 프로필을 붙이지 않습니다.</p>}
      </section>

      <section className={sec} aria-labelledby="r4">
        <h2 id="r4" className="text-lg font-semibold">04 해외 리뷰가 국내 트림에도 해당하나</h2>
        <ul className="grid gap-1 text-sm">
          {g.map((x) => (
            <li key={x.dim} className="flex flex-wrap items-center gap-2">
              <span className="w-28">{DIM_LABEL[x.dim]}</span>
              <KrBadge badge={krBadge(x.global!.review_count, x.kr?.review_count ?? 0)} />
              <span className="text-xs text-[var(--cl-muted)]">국내 해당 리뷰 {x.kr?.review_count ?? 0} / 전체 {x.global!.review_count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={sec} aria-labelledby="r5">
        <h2 id="r5" className="text-lg font-semibold">05 리뷰 차량과 국내 트림의 차이</h2>
        {deltas.length
          ? <ul className="list-disc pl-5 text-sm">{deltas.map((x, i) => <li key={i}>리뷰 차량 {x.review_trim_name} ({x.review_market_code}) → 국내 {x.kr_trim_name} · {EQUIV_LABEL[x.equivalence] ?? x.equivalence}{x.delta_notes ? `: ${x.delta_notes}` : ''}</li>)}</ul>
          : <p className="text-sm text-[var(--cl-muted)]">국내 트림과 연결된 해외 리뷰 트림이 아직 없습니다.</p>}
      </section>

      <section className={sec} aria-labelledby="r6">
        <h2 id="r6" className="text-lg font-semibold">06 시승 때 확인할 점</h2>
        {checks.length
          ? <ul className="flex flex-col gap-2 text-sm">{checks.map(({ r, ask }) => <li key={r.dimension} data-check-item={r.dimension}><b>{DIM_LABEL[r.dimension]}</b> — {GRADE_ADVICE[r.grade ?? '']} {ask}</li>)}</ul>
          : <p className="text-sm text-[var(--cl-muted)]">의견이 갈린 항목이 없습니다. 허브의 체크리스트에서 궁금한 항목을 골라 보세요.</p>}
      </section>

      <section className={sec} aria-labelledby="r7">
        <h2 id="r7" className="text-lg font-semibold">07 이 리포트에 없는 것</h2>
        <ul className="list-disc pl-5 text-sm text-[var(--cl-ink-2)]">
          {thin.length ? <li>리뷰가 부족한 항목: {thin.map((r) => DIM_LABEL[r.dimension]).join(', ')}</li> : null}
          <li>같은 차급 다른 차와의 위치 비교는 리뷰 분석이 공개된 차종이 더 쌓이면 추가합니다.</li>
          <li>가격은 공식 가격표 기준이며 옵션·프로모션에 따라 실제 구매가는 다릅니다.</li>
        </ul>
      </section>

      <section className={sec} aria-labelledby="r8">
        <h2 id="r8" className="text-lg font-semibold">08 다음 단계</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <a className={pill} href={`${base}#review-intelligence`}>근거와 함께 리뷰 보기</a>
          <a className={pill} href={`${base}/consensus-card.png`}>공유용 합의 카드</a>
          {browse?.brand_test_drive_url ? <a className={pill} href={browse.brand_test_drive_url} target="_blank" rel="noopener noreferrer">공식 홈페이지에서 시승 신청 ↗</a> : null}
        </div>
      </section>

      <AnalysisSources rows={sources} slug={hub.generation_slug} heading="09 이 분석에 쓴 출처" />
    </main>
  );
}
