import { describe, expect, it } from 'vitest';
import { hasPlaceholder, noteTemplate, overseasDefaults } from './presets';

describe('mapping desk presets', () => {
  it('overseas defaults: market-specific axes off or partial, the rest applicable', () => {
    const d = overseasDefaults(['RIDE', 'VALUE', 'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT', 'POWERTRAIN']);
    expect(d).toEqual({ RIDE: 'APPLICABLE', VALUE: 'PARTIAL', AS_NETWORK: 'NOT_APPLICABLE', RESIDUAL: 'NOT_APPLICABLE', PROMOTION_VOLATILITY: 'NOT_APPLICABLE', KR_OPTION_FIT: 'NOT_APPLICABLE', POWERTRAIN: 'APPLICABLE' });
  });
  it('CLOSE template is complete; unknown facts stay as placeholders that block submit', () => {
    const close = noteTemplate({ market: 'US', reviewTrim: 'E 450', krTrim: 'E 450 4MATIC AMG Line', equivalence: 'CLOSE' });
    expect(close).toBe('미국 사양 E 450. 국내 E 450 4MATIC AMG Line과 엔진·구동 방식 같음. 옵션·패키지 구성은 시장별로 다를 수 있음.');
    expect(hasPlaceholder(close)).toBe(false);
    expect(hasPlaceholder(noteTemplate({ market: 'DE', reviewTrim: '520d', krTrim: '520i', equivalence: 'DIFFERENT_POWERTRAIN' }))).toBe(true);
    expect(hasPlaceholder(noteTemplate({ market: 'MY', reviewTrim: '', krTrim: '530i', equivalence: 'CLOSE' }))).toBe(true); // no review trim name yet
    expect(noteTemplate({ market: 'MY', reviewTrim: '530i M Sport', krTrim: '', equivalence: 'NOT_SOLD' })).toContain('말레이시아 사양 530i M Sport. 국내 미판매');
  });
});
