// /admin/growth — the growth report on screen (same numbers as scripts/ops/growth-report.ts and /coach): funnel,
// demand, review-intelligence gaps, catalog readiness, next actions. Read-only; editors see it, nobody acts from here.
import { serviceClient } from '@/lib/db/server';
import { computeGrowth } from '@/lib/ops/growth';
import { mediaKitLines } from '@/lib/ops/media-kit';
import { CopyLines } from './copy-lines';

const WINDOWS = [7, 14, 30, 90];
// what each event means on screen (00 D-89)
const EVENT_KO: Record<string, string> = {
  VIEW: '페이지 보기', WEIGHT_CHANGE: '비교 가중치 조작', CLAIM_CLICK: '리뷰 claim 열기', SOURCE_CLICK: '출처 클릭', OUTBOUND_CLICK: '외부 링크 클릭',
  DISCOVER_VIEW: '구경 화면 보기', CARD_IMPRESSION: '카드 노출', VEHICLE_OPEN: '차종 열기', SAVE: 'Garage 저장', UNSAVE: 'Garage 빼기',
  NEXT_CAR_CLICK: '다음 차 클릭', GARAGE_VIEW: 'Garage 보기', GARAGE_COMPARE_START: 'Garage 나란히 보기 시작',
};
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);

export default async function GrowthPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: d } = await searchParams;
  const days = WINDOWS.includes(Number(d)) ? Number(d) : 14;
  const r = await computeGrowth(serviceClient(), days);
  const top = Math.max(1, ...r.funnel.stages.map((s) => s.sessions));
  const card = 'rounded border bg-white p-4';
  const kit = mediaKitLines(r).join('\n');
  return (
    <main className="flex flex-col gap-5" data-growth>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Growth</h1>
          <p className="mt-1 text-sm text-neutral-600">익명 세션 기준. SYNTHETIC 테스트 데이터는 빠집니다. 숫자는 터미널 리포트·/coach와 같은 계산입니다.</p>
        </div>
        <nav aria-label="기간" className="flex gap-1 text-sm">
          {WINDOWS.map((w) => <a key={w} href={`/admin/growth?days=${w}`} className={`rounded border px-3 py-1 ${w === days ? 'bg-neutral-900 text-white' : 'bg-white'}`} aria-current={w === days ? 'page' : undefined}>{w}일</a>)}
        </nav>
      </div>

      <section className={card} aria-labelledby="kit-h" data-media-kit>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="kit-h" className="font-semibold">미디어 킷 요약 (내부)</h2>
          <CopyLines text={kit} />
        </div>
        <p className="mt-1 text-xs text-neutral-600">수입사 제안서에 붙여 넣을 숫자입니다. 익명 집계이며 이 화면에서 아무것도 보내지 않습니다. 제안 시작 기준은 아직 정하지 않았습니다(OUTREACH_TRAFFIC_FLOOR).</p>
        <pre className="mt-2 whitespace-pre-wrap rounded bg-neutral-50 p-3 text-sm leading-relaxed" data-media-kit-text>{kit}</pre>
      </section>

      <section className={card} aria-labelledby="funnel-h" data-funnel>
        <h2 id="funnel-h" className="font-semibold">성장 퍼널</h2>
        <ol className="mt-3 flex flex-col gap-2">
          {r.funnel.stages.map((s) => (
            <li key={s.stage} className="grid grid-cols-[9rem_1fr_7rem] items-center gap-3 text-sm">
              <span>{s.stage}</span>
              <span className="h-3 rounded bg-neutral-100"><span className="block h-3 rounded bg-neutral-800" style={{ width: `${(s.sessions / top) * 100}%` }} /></span>
              <span className="tabular-nums">{s.sessions.toLocaleString('ko-KR')} <span className="text-xs text-neutral-500">{s.from_prev === null ? '' : `(${pct(s.from_prev)})`}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm">초기 KPI · 표본 하한({r.funnel.pair_floor}세션) 넘긴 비교 조합 <b className="tabular-nums" data-kpi-pairs>{r.funnel.pairs_over_floor}</b> / 전체 {r.funnel.pairs_total}</p>
        <p className="mt-1 text-xs text-neutral-600">시승 링크: {r.funnel.test_drive_by_brand.map(([b, n]) => `${b} ${n}`).join(' · ') || '—'} · 영상 근거 클릭 {r.funnel.video_timestamp_clicks}</p>
      </section>
      <section className={card} aria-labelledby="events-h" data-event-counts>
        <h2 id="events-h" className="font-semibold">이벤트 집계 ({r.window_days}일)</h2>
        <p className="mt-1 text-xs text-neutral-600">이벤트 이름별 건수와 세션 수만 보여 줍니다(목표 숫자 없음). 출처·외부 클릭은 종류별로 나눴습니다.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-neutral-600"><tr><th className="p-2">이벤트</th><th className="p-2">뜻</th><th className="p-2 text-right">건수</th><th className="p-2 text-right">세션</th><th className="p-2">종류별</th></tr></thead>
            <tbody>
              {r.event_counts.map((e) => (
                <tr key={e.name} className="border-t" data-event={e.name}>
                  <td className="p-2 font-mono text-xs">{e.name}</td>
                  <td className="p-2 text-xs text-neutral-600">{EVENT_KO[e.name] ?? ''}</td>
                  <td className="p-2 text-right tabular-nums">{e.count}</td>
                  <td className="p-2 text-right tabular-nums">{e.sessions}</td>
                  <td className="p-2 text-xs text-neutral-600">{e.kinds.map((k) => `${k.kind} ${k.count}`).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card} aria-labelledby="demand-h">
          <h2 id="demand-h" className="font-semibold">수요 신호</h2>
          <p className="mt-2 text-sm">세션 {r.demand.sessions} · 열람률 {pct(r.demand.open_rate)} · 저장률 {pct(r.demand.save_rate)} · 다음 차 클릭률 {pct(r.demand.next_car_rate)} · 리뷰 근거 클릭 {r.demand.review_clicks}</p>
          <h3 className="mt-3 text-xs font-semibold text-neutral-500">많이 연 차종</h3>
          <p className="text-sm">{r.demand.top_opened.map(([k, n]) => `${k}(${n})`).join(', ') || '—'}</p>
          <h3 className="mt-2 text-xs font-semibold text-neutral-500">많이 저장한 차종</h3>
          <p className="text-sm">{r.demand.top_saved.map(([k, n]) => `${k}(${n})`).join(', ') || '—'}</p>
          <h3 className="mt-2 text-xs font-semibold text-neutral-500">나란히 본 조합</h3>
          <p className="text-sm">{r.demand.compare_pairs.map(([k, n]) => `${k}(${n})`).join(', ') || '—'}</p>
        </section>
        <section className={card} aria-labelledby="brand-h" data-audience-by-brand>
          <h2 id="brand-h" className="font-semibold">브랜드별 관심 (세션 수 · 최근 {r.window_days}일)</h2>
          <p className="mt-1 text-xs text-neutral-600">익명 집계입니다. 수입사 제안 근거로 쌓아 두는 숫자이며 외부에 공개하지 않습니다(docs/strategy/monetization_reverse.md).</p>
          {r.audience_by_brand.length ? (
            <table className="mt-2 w-full text-sm">
              <thead className="text-left text-xs text-neutral-600"><tr><th className="py-1">브랜드</th><th className="py-1 text-right">열람</th><th className="py-1 text-right">저장</th><th className="py-1 text-right">비교</th><th className="py-1 text-right">시승 링크</th></tr></thead>
              <tbody>{r.audience_by_brand.map((b) => <tr key={b.brand} className="border-t" data-brand-row={b.brand}><td className="py-1">{b.name}</td><td className="py-1 text-right tabular-nums">{b.open}</td><td className="py-1 text-right tabular-nums">{b.save}</td><td className="py-1 text-right tabular-nums">{b.compare}</td><td className="py-1 text-right tabular-nums">{b.test_drive}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-2 text-sm text-neutral-500">아직 집계할 이용 기록이 없습니다.</p>}
        </section>
        <section className={card} aria-labelledby="catalog-h">
          <h2 id="catalog-h" className="font-semibold">구경 카탈로그</h2>
          <p className="mt-2 text-sm">세대 {r.browse_summary.generations} · 공개 {r.browse_summary.listed} · 확인된 가격 {r.browse_summary.priced} · 확인된 사진 {r.browse_summary.with_checked_photos}</p>
        </section>
      </div>

      <section className={card} aria-labelledby="tiera-h">
        <h2 id="tiera-h" className="font-semibold">리뷰 분석(TIER_A) 막힌 곳</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-neutral-500"><tr><th className="p-2">차종</th><th className="p-2">공개</th><th className="p-2">출처/{r.gate.min_sources}</th><th className="p-2">국가/{r.gate.min_countries}</th><th className="p-2">claim 승인</th><th className="p-2">막힌 곳</th></tr></thead>
            <tbody>
              {r.tier_a.map((a) => (
                <tr key={a.slug} className="border-t">
                  <td className="p-2">{a.name}</td><td className="p-2">{a.published ? '공개' : '—'}</td>
                  <td className="p-2 tabular-nums">{a.publishers}</td><td className="p-2 tabular-nums">{a.countries}</td>
                  <td className="p-2 tabular-nums">{a.approved}/{a.claims}</td><td className="p-2 text-xs text-neutral-600">{a.gaps.join(' · ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={card} aria-labelledby="next-h">
        <h2 id="next-h" className="font-semibold">다음 할 일 (점수순 · 사람이 결정)</h2>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm">
          {r.next_actions.map((a, i) => <li key={i}><span className="rounded border px-1 text-[11px]">{a.who === 'HUMAN' ? '사람' : 'Claude'}</span> {a.what} <span className="text-xs text-neutral-500">— {a.why}</span></li>)}
        </ol>
      </section>
    </main>
  );
}
