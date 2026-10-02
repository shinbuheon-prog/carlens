import { describe, expect, it } from 'vitest';
import { rankCandidates, score, trimKey } from './matcher';

// KR trim names in the format of the official price lists (no prices here)
const KR_G60 = ['520i', '520i M 스포츠', '530i xDrive', '530i xDrive M 스포츠', '523d', '530e xDrive M 스포츠 프로'].map((name, i) => ({ id: `g${i}`, name }));
const KR_W214 = ['E 200 AVANTGARDE', 'E 200 EXCLUSIVE', 'E 450 4MATIC AMG Line', 'E 450 4MATIC EXCLUSIVE'].map((name, i) => ({ id: `w${i}`, name }));

describe('matcher (D-12, code only)', () => {
  it('reads model token, drivetrain and package words', () => {
    expect(trimKey('530i xDrive M 스포츠')).toEqual({ model: '530i', awd: true, packages: ['msport'] });
    expect(trimKey('E 200 Exclusive')).toEqual({ model: 'e200', awd: false, packages: ['exclusive'] });
    expect(score('520i', '520i')).toBe(1);
    expect(score('540i xDrive', '530i xDrive')).toBe(0);
  });
  it('exact trim -> confidence 1 (MATCHED)', () => {
    expect(rankCandidates('520i', KR_G60)).toMatchObject({ best: { name: '520i' }, confidence: 1 });
    expect(rankCandidates('E 200 Exclusive', KR_W214)).toMatchObject({ best: { name: 'E 200 EXCLUSIVE' }, confidence: 1 });
  });
  it('a model not sold in KR or an ambiguous package -> below 0.85 (NEEDS_HUMAN)', () => {
    expect(rankCandidates('540i xDrive', KR_G60).confidence).toBe(0);
    const e450 = rankCandidates('E 450 4MATIC', KR_W214);
    expect(e450.candidates.map((c) => c.name)).toEqual(['E 450 4MATIC AMG Line', 'E 450 4MATIC EXCLUSIVE']);
    expect(e450.confidence).toBeLessThan(0.85);
    expect(rankCandidates(null, KR_G60)).toEqual({ best: null, confidence: 0, candidates: [] });
  });
});
