// Display labels and fixed public rules (values from docs/00 §4, D-05, D-20).
export const DIM_LABEL: Record<string, string> = {
  RIDE: '승차감', HANDLING: '핸들링', NVH: '정숙성', POWERTRAIN: '파워트레인', EFFICIENCY: '연비·효율', INTERIOR_QUALITY: '실내 품질',
  INFOTAINMENT: '인포테인먼트', SECOND_ROW: '2열 공간', CARGO: '적재 공간', VALUE: '가성비', AS_NETWORK: 'A/S 네트워크', RESIDUAL: '잔존가치',
  PROMOTION_VOLATILITY: '프로모션 변동', KR_OPTION_FIT: '국내 옵션 적합성',
};
export const GLOBAL_DIMS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE'];
export const ALL_DIMS = [...GLOBAL_DIMS, 'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT'];
// COMPARE_SLIDER_DIMENSIONS (00 §4)
export const SLIDER_DIMS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'VALUE'];
export const DEFAULT_WEIGHT = 3; // DEFAULT_WEIGHT, range 1–5
export const GRADE_LABEL: Record<string, string> = { AGREEMENT: '의견 일치', SOME_DISAGREEMENT: '일부 이견', DISAGREEMENT: '의견 갈림' };
export const EQUIV_LABEL: Record<string, string> = { SAME: '같은 트림', CLOSE: '유사 트림', DIFFERENT_POWERTRAIN: '다른 파워트레인', NOT_SOLD: '국내 미판매' };
export const STALE_FACT_DAYS_WARN = 30;

// KR_BADGE_RULE (D-20)
export function krBadge(globalCount: number, krCount: number): '전체 적용' | '일부 적용' | '해외 전용' | null {
  if (globalCount === 0) return null;
  if (krCount === 0) return '해외 전용';
  return krCount === globalCount ? '전체 적용' : '일부 적용';
}

export const kstDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : null);
export const won = (n: number | null) => (n == null ? null : `${Math.round(n).toLocaleString('ko-KR')}원`);
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
