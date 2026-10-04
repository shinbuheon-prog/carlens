import { describe, expect, it } from 'vitest';
import { assistFlags, locateExcerpt, reviewOrder, type AssistClaim } from './assist';

// SYNTHETIC paragraphs and claims (no real review text)
const P = { '1': 'SYNTHETIC 리뷰어는 “저속에서 승차감이 다소   단단하다”고 적었다.', '2': 'SYNTHETIC 실내 소재는 가격대에 맞는다.' };
const c = (o: Partial<AssistClaim> & { id: string }): AssistClaim => ({
  dimension: 'RIDE', polarity: 'NEG', claim_type: 'OPINION', paraphrase_ko: 'SYNTHETIC', original_excerpt: null, trim_dependent: false,
  confidence: 0.9, status: 'EXTRACTED', claim_evidence: [{ locator_type: 'PARAGRAPH', locator_value: '1' }], ...o,
});

describe('locateExcerpt', () => {
  it('finds the excerpt across quotes, case and extra spaces and returns offsets in the original text', () => {
    const at = locateExcerpt(P['1'], '저속에서 승차감이 다소 단단하다');
    expect(at).not.toBeNull();
    expect(P['1'].slice(at![0], at![1])).toBe('저속에서 승차감이 다소   단단하다');
  });
  it('returns null when the excerpt is not in the paragraph or too short', () => {
    expect(locateExcerpt(P['1'], '고속에서 조용하다')).toBeNull();
    expect(locateExcerpt(P['1'], '단')).toBeNull();
    expect(locateExcerpt(P['1'], null)).toBeNull();
  });
});

describe('assistFlags', () => {
  it('blocks a claim without evidence and asks to check an excerpt that is not in its paragraph', () => {
    const a = c({ id: 'a', claim_evidence: [] });
    const b = c({ id: 'b', original_excerpt: '고속에서 조용하다', dimension: 'NVH' });
    expect(assistFlags(a, P, [a]).map((f) => f.key)).toContain('NO_EVIDENCE');
    expect(assistFlags(b, P, [b]).map((f) => f.key)).toEqual(['EXCERPT_NOT_FOUND']);
  });
  it('notes duplicates within a review, facts, trim dependence and a missing polarity', () => {
    const a = c({ id: 'a' });
    const b = c({ id: 'b', claim_type: 'FACT', polarity: null, trim_dependent: true });
    const d = c({ id: 'd', dimension: 'CARGO', polarity: null });
    expect(assistFlags(b, P, [a, b]).map((f) => f.key)).toEqual(['DUPLICATE_DIMENSION', 'FACT_CHECK', 'TRIM_DEPENDENT']);
    expect(assistFlags(d, P, [a, b, d]).map((f) => f.key)).toEqual(['NO_POLARITY']);
  });
  it('ignores rejected claims when looking for duplicates', () => {
    const a = c({ id: 'a' });
    const r = c({ id: 'r', status: 'REJECTED' });
    expect(assistFlags(a, P, [a, r])).toEqual([]);
  });
});

describe('reviewOrder', () => {
  it('puts pending blocked, then to-check, then the rest (low confidence first); decided claims last', () => {
    const rows = [
      c({ id: 'done', status: 'APPROVED', claim_evidence: [] }),
      c({ id: 'ok-high', dimension: 'CARGO', confidence: 0.95 }),
      c({ id: 'ok-low', dimension: 'VALUE', confidence: 0.6 }),
      c({ id: 'check', dimension: 'NVH', original_excerpt: '고속에서 조용하다' }),
      c({ id: 'block', dimension: 'HANDLING', claim_evidence: [] }),
    ];
    const o = reviewOrder(rows, P);
    expect(o.map((x) => x.row.id)).toEqual(['block', 'check', 'ok-low', 'ok-high', 'done']);
    expect(o.filter((x) => x.clean && x.row.status === 'EXTRACTED').map((x) => x.row.id)).toEqual(['ok-low', 'ok-high']);
  });
});
