import { describe, expect, it } from 'vitest';
import { consensusProfile } from './labels';

const r = (grade: string | null, insufficient = false) => ({ grade, insufficient });

describe('consensusProfile (D-95)', () => {
  it('0 split dimensions -> one voice; 1–2 -> mostly; 3+ -> taste', () => {
    expect(consensusProfile([r('AGREEMENT'), r('SOME_DISAGREEMENT'), r('AGREEMENT')])?.key).toBe('ONE_VOICE');
    expect(consensusProfile([r('DISAGREEMENT'), r('AGREEMENT'), r('DISAGREEMENT'), r('AGREEMENT')])?.key).toBe('MOSTLY');
    expect(consensusProfile([r('DISAGREEMENT'), r('DISAGREEMENT'), r('DISAGREEMENT'), r('AGREEMENT')])?.key).toBe('TASTE');
  });
  it('no profile when more than half of the dimensions have too few reviews; insufficient rows never count as split', () => {
    expect(consensusProfile([r(null, true), r(null, true), r('AGREEMENT')])).toBeNull();
    expect(consensusProfile([r('DISAGREEMENT', true), r('AGREEMENT'), r('AGREEMENT')])?.key).toBe('ONE_VOICE');
    expect(consensusProfile([])).toBeNull();
  });
});
