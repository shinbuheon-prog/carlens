// Media kit summary (docs/strategy/monetization_reverse.md P1-7): the growth report's numbers as plain lines an owner
// can paste into an importer proposal. Anonymous aggregates only; internal screen; no threshold or verdict is added
// here (when to reach out is DECISION_NEEDED: OUTREACH_TRAFFIC_FLOOR). Pure: same report in, same lines out.
import type { GrowthReport } from './growth';

export function mediaKitLines(r: Pick<GrowthReport, 'window_days' | 'demand' | 'funnel' | 'browse_summary' | 'audience_by_brand'>): string[] {
  const stage = (name: string) => r.funnel.stages.find((s) => s.stage.includes(name))?.sessions ?? 0;
  const brands = r.audience_by_brand.filter((b) => b.open > 0).slice(0, 5);
  const lines = [
    `carlens — 국내 수입차 공식 가격·출처를 밝힌 리뷰 합의 (최근 ${r.window_days}일, 익명 세션 기준)`,
    `방문 세션 ${r.demand.sessions} · 차종 열람 세션 ${stage('차량 열람')} · 저장 세션 ${stage('저장')} · 두 대 비교 세션 ${stage('두 대 비교')} · 공식 시승 페이지 이동 세션 ${stage('시승')}`,
    `공개 차종 ${r.browse_summary.listed} · 공식 가격 확인 차종 ${r.browse_summary.priced} · 출처 확인 사진이 있는 차종 ${r.browse_summary.with_checked_photos}`,
  ];
  if (brands.length) lines.push(`브랜드별 관심(열람/저장/비교/시승 이동 세션): ${brands.map((b) => `${b.name} ${b.open}/${b.save}/${b.compare}/${b.test_drive}`).join(' · ')}`);
  if (r.demand.compare_pairs.length) lines.push(`나란히 본 조합: ${r.demand.compare_pairs.slice(0, 5).map(([k, n]) => `${k} (${n})`).join(' · ')}`);
  lines.push('운영 원칙: 차량 사이에 점수·순위를 매기지 않고, 리뷰 합의와 근거 화면은 광고와 분리합니다.');
  return lines;
}
