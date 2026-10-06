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
export const EQUIV_LABEL: Record<string, string> = { SAME: '같은 트림', CLOSE: '유사 트림', DIFFERENT_POWERTRAIN: '다른 파워트레인', NOT_SOLD: '국내 미판매', UNKNOWN: '트림 확인 안 됨' };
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

// TEST_DRIVE_CHECKLIST (00 D-94): consumer questions -> one consensus dimension (or the KR trim difference), the copy
// per disagreement grade, and what to check on a test drive. Fixed copy; no recommendation, no ranking.
export const CHECKLIST: { key: string; question: string; dimension: string | null; ask: string }[] = [
  { key: 'ride', question: '승차감이 딱딱하지 않을까?', dimension: 'RIDE', ask: '요철·과속방지턱을 지날 때 충격이 얼마나 전해지는지 보세요. 가능하면 사려는 트림과 같은 휠 크기로 타 보세요.' },
  { key: 'nvh', question: '고속에서 조용할까?', dimension: 'NVH', ask: '시속 80km 이상에서 바람 소리와 노면 소음을 들어 보세요.' },
  { key: 'second_row', question: '2열에 어른이 편하게 탈까?', dimension: 'SECOND_ROW', ask: '운전석을 내 자세에 맞춘 뒤 바로 뒤에 앉아 무릎·머리 공간을 확인하세요.' },
  { key: 'cargo', question: '짐이 충분히 들어갈까?', dimension: 'CARGO', ask: '평소 싣는 짐(유모차·골프백 등)을 기준으로 트렁크 깊이와 입구 높이를 보세요.' },
  { key: 'interior', question: '실내 마감이 가격만큼 좋을까?', dimension: 'INTERIOR_QUALITY', ask: '자주 손이 닿는 곳(도어 손잡이·센터 콘솔)의 소재와 마감을 직접 만져 보세요.' },
  { key: 'infotainment', question: '화면·내비가 쓰기 편할까?', dimension: 'INFOTAINMENT', ask: '내비 목적지 입력과 휴대폰 연결을 직접 해 보세요.' },
  { key: 'efficiency', question: '연비·전비가 괜찮을까?', dimension: 'EFFICIENCY', ask: '시승 차의 평균 연비(전비) 표시를 제원 블록의 공식 값과 비교해 보세요.' },
  { key: 'kr_trim', question: '국내 옵션 구성이 해외 리뷰 차와 같을까?', dimension: null, ask: '국내 트림의 엔진·구동 방식·옵션이 리뷰 차량과 같은지 공식 가격표와 함께 확인하세요.' },
];
// what to check on a test drive for every global dimension (checklist questions reuse these; the report covers all)
export const TEST_DRIVE_ASK: Record<string, string> = {
  ...Object.fromEntries(CHECKLIST.filter((c) => c.dimension).map((c) => [c.dimension!, c.ask])),
  HANDLING: '코너와 차선 변경에서 핸들 반응과 차체 기울기를 느껴 보세요.',
  POWERTRAIN: '출발·추월 가속과 저속에서의 변속 충격을 확인하세요.',
  VALUE: '사려는 트림의 기본 옵션 구성을 공식 가격표에서 직접 확인하세요.',
};
export const GRADE_ADVICE: Record<string, string> = {
  AGREEMENT: '리뷰어 대부분이 같은 평가입니다.',
  SOME_DISAGREEMENT: '평가가 갈립니다. 시승 때 직접 확인해 보세요.',
  DISAGREEMENT: '리뷰어마다 크게 다릅니다. 이 항목은 꼭 시승으로 확인하세요.',
};
export const INSUFFICIENT_ADVICE = '아직 리뷰가 부족합니다.';

// CONSENSUS_PROFILE (00 D-95): a fixed rule over the GLOBAL consensus, no model involved. Split = grade DISAGREEMENT.
// No profile when more than half of the dimensions have too few reviews.
export function consensusProfile(rows: { grade: string | null; insufficient: boolean }[]): { key: string; label: string; rule: string } | null {
  if (!rows.length || rows.filter((r) => r.insufficient).length * 2 > rows.length) return null;
  const split = rows.filter((r) => !r.insufficient && r.grade === 'DISAGREEMENT').length;
  if (split === 0) return { key: 'ONE_VOICE', label: '평가가 한목소리', rule: '의견이 갈린 항목 0개' };
  if (split <= 2) return { key: 'MOSTLY', label: '대체로 일치, 일부 갈림', rule: `의견이 갈린 항목 ${split}개(1~2개)` };
  return { key: 'TASTE', label: '취향을 타는 차', rule: `의견이 갈린 항목 ${split}개(3개 이상)` };
}
