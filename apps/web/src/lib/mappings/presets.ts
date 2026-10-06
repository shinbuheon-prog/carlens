// Mapping desk helpers (track G · G0-4): a delta-note template and the overseas-review axis defaults. Both only fill
// the form; the person edits and confirms (rule 9: no mapping is confirmed without a person). Facts the desk cannot
// know (e.g. which engine) are left as "___" and the form refuses to submit until they are replaced.
export const PLACEHOLDER = '___';

// axes that depend on the Korean market (price, service network, resale, promotions, local options)
export const OVERSEAS_AXES: Record<string, 'APPLICABLE' | 'PARTIAL' | 'NOT_APPLICABLE'> = {
  VALUE: 'PARTIAL', AS_NETWORK: 'NOT_APPLICABLE', RESIDUAL: 'NOT_APPLICABLE', PROMOTION_VOLATILITY: 'NOT_APPLICABLE', KR_OPTION_FIT: 'NOT_APPLICABLE',
};

export function overseasDefaults(dims: readonly string[]): Record<string, string> {
  return Object.fromEntries(dims.map((d) => [d, OVERSEAS_AXES[d] ?? 'APPLICABLE']));
}

const MARKET_KO: Record<string, string> = { US: '미국', CA: '캐나다', GB: '영국', UK: '영국', DE: '독일', FR: '프랑스', IT: '이탈리아', AU: '호주', NZ: '뉴질랜드', IE: '아일랜드', MY: '말레이시아', SG: '싱가포르', JP: '일본', CN: '중국', IN: '인도', ZA: '남아프리카공화국', AE: '아랍에미리트', NL: '네덜란드', SE: '스웨덴', CH: '스위스', AT: '오스트리아', ES: '스페인' };
export const marketLabel = (code: string) => MARKET_KO[code.toUpperCase()] ?? code.toUpperCase();

export function noteTemplate(i: { market: string; reviewTrim: string; krTrim: string; equivalence: string }): string {
  const head = `${marketLabel(i.market)} 사양 ${i.reviewTrim.trim() || PLACEHOLDER}.`;
  const kr = i.krTrim || PLACEHOLDER;
  switch (i.equivalence) {
    case 'CLOSE': return `${head} 국내 ${kr}과 엔진·구동 방식 같음. 옵션·패키지 구성은 시장별로 다를 수 있음.`;
    case 'DIFFERENT_POWERTRAIN': return `${head} 국내 ${kr}과 파워트레인 다름: 리뷰 차량 ${PLACEHOLDER}, 국내 ${PLACEHOLDER}. 옵션·패키지 구성은 시장별로 다를 수 있음.`;
    case 'NOT_SOLD': return `${head} 국내 미판매 트림. 가장 가까운 국내 트림 ${kr} 기준으로만 참고. 차이: ${PLACEHOLDER}.`;
    default: return `${head} 국내 ${kr}과 같은 사양.`;
  }
}

export const hasPlaceholder = (s: string) => s.includes(PLACEHOLDER);
