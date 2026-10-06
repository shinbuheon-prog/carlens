import { describe, expect, it } from 'vitest';
import { planBulk } from './bulk';

const kr = [{ id: 'k1', name: 'E 450 4MATIC AMG Line' }, { id: 'k2', name: 'E 450 4MATIC EXCLUSIVE' }, { id: 'k3', name: 'E 200 AMG Line' }];

describe('planBulk (D-119)', () => {
  it('KR review with a matching trim -> SAME, all axes applicable', () => {
    const p = planBulk({ id: 'r', market: 'KR', candidate: 'E 200 AMG Line' }, kr);
    expect(p).toMatchObject({ equivalence: 'SAME', kr_trim_id: 'k3', delta_notes: null });
    expect(Object.values((p as { dimensions: Record<string, string> }).dimensions).every((v) => v === 'APPLICABLE')).toBe(true);
  });
  it('overseas review with a candidate -> CLOSE to the top trim; a tie is named in the note; overseas defaults', () => {
    const p = planBulk({ id: 'r', market: 'US', candidate: 'E 450' }, kr) as { equivalence: string; kr_trim_id: string; delta_notes: string; dimensions: Record<string, string> };
    expect(p.equivalence).toBe('CLOSE');
    expect(p.delta_notes).toContain('미국 사양 E 450.');
    expect(p.delta_notes).toContain('패키지 확인 안 됨');
    expect(p.delta_notes).not.toContain('___');
    expect([p.dimensions.VALUE, p.dimensions.RESIDUAL, p.dimensions.RIDE]).toEqual(['PARTIAL', 'NOT_APPLICABLE', 'APPLICABLE']);
  });
  it('no candidate or no matching KR trim -> UNKNOWN without a KR trim, trim-dependent axes partial', () => {
    for (const candidate of [null, '540i']) {
      const p = planBulk({ id: 'r', market: 'UK', candidate }, kr) as { equivalence: string; kr_trim_id: string | null; review_trim_name: string; delta_notes: string; dimensions: Record<string, string> };
      expect(p).toMatchObject({ equivalence: 'UNKNOWN', kr_trim_id: null, review_trim_name: '트림 미확인' });
      expect(p.delta_notes).toContain('영국 사양, 리뷰 차량 트림 확인 안 됨');
      expect([p.dimensions.POWERTRAIN, p.dimensions.RIDE, p.dimensions.INTERIOR_QUALITY, p.dimensions.AS_NETWORK]).toEqual(['PARTIAL', 'PARTIAL', 'APPLICABLE', 'NOT_APPLICABLE']);
    }
  });
  it('KR review without a match and unknown market are left for one-by-one mapping', () => {
    expect(planBulk({ id: 'r', market: 'KR', candidate: null }, kr)).toHaveProperty('error');
    expect(planBulk({ id: 'r', market: null, candidate: 'E 450' }, kr)).toHaveProperty('error');
  });
});
