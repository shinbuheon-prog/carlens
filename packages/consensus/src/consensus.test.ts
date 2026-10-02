// T6.1 / T6.2: hand-computed expectations. Fixture IDs are SYNTHETIC.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLAIM_DIMENSION } from '@carlens/schemas';
import { computeSnapshots, DIMENSION_ORDER, giniV1, grade, serialize, trimExplained, MIN_REVIEWS_FOR_DISPLAY, type ReviewDimensionVote } from './index';

const fixture = (f: string) => new URL(`../fixtures/${f}`, import.meta.url);
const basic = JSON.parse(readFileSync(fixture('votes-basic.json'), 'utf8')) as ReviewDimensionVote[];
const vote = (i: number, polarity: 'POS' | 'NEU' | 'NEG', o: Partial<ReviewDimensionVote> = {}): ReviewDimensionVote => ({
  review_id: `r${i}`, generation_id: 'g', dimension: 'RIDE', polarity, applicability: 'APPLICABLE', claim_ids: [`c${i}`], source_id: `s${i}`, kr_trim_id: null, ...o,
});

describe('gini_v1 (00 §4 DISAGREEMENT_ALGORITHM)', () => {
  it('1. boundary 0: all votes the same', () => {
    expect(giniV1(5, 0, 0)).toBe(0);
    expect(giniV1(0, 0, 1)).toBe(0);
  });
  it('2. boundary 1: equal thirds', () => {
    expect(giniV1(1, 1, 1)).toBe(1);
    expect(giniV1(4, 4, 4)).toBe(1);
  });
  it('3. two-way even split is 0.75; 2:1 is 0.6667 (4 decimals, numeric(5,4))', () => {
    expect(giniV1(1, 0, 1)).toBe(0.75);
    expect(giniV1(2, 0, 1)).toBe(0.6667);
  });
  it('4. no votes -> null', () => {
    expect(giniV1(0, 0, 0)).toBeNull();
  });
  it('5. exact on integers (no float drift): 9:1 = 0.27, 2:1:1 = 0.9375', () => {
    expect(giniV1(9, 0, 1)).toBe(0.27);
    expect(giniV1(2, 1, 1)).toBe(0.9375);
  });
});

describe('grade (D-05 codes, D-06 rounding)', () => {
  it('6. band edges after rounding the stored index to 2 decimals', () => {
    expect(grade(0)).toBe('AGREEMENT');
    expect(grade(0.3349)).toBe('AGREEMENT');
    expect(grade(0.335)).toBe('SOME_DISAGREEMENT');
    expect(grade(0.6649)).toBe('SOME_DISAGREEMENT');
    expect(grade(0.665)).toBe('DISAGREEMENT');
    expect(grade(1)).toBe('DISAGREEMENT');
    expect(grade(null)).toBeNull();
  });
});

describe('computeSnapshots', () => {
  it('7. fixture votes -> expected rows, byte for byte (T6.2)', () => {
    expect(serialize(computeSnapshots(basic))).toBe(readFileSync(fixture('expected-basic.json'), 'utf8').replace(/\r\n/g, '\n'));
  });
  it('8. two runs (and shuffled input) give identical bytes', () => {
    const a = serialize(computeSnapshots(basic));
    const b = serialize(computeSnapshots([...basic].reverse()));
    expect(b).toBe(a);
    expect(serialize(computeSnapshots(basic))).toBe(a);
  });
  it('9. KR_APPLICABLE keeps APPLICABLE and PARTIAL (one vote each), drops NOT_APPLICABLE and NULL', () => {
    const rows = computeSnapshots([vote(1, 'POS'), vote(2, 'NEG', { applicability: 'PARTIAL' }), vote(3, 'NEG', { applicability: 'NOT_APPLICABLE' }), vote(4, 'POS', { applicability: null })]);
    const g = rows.find((r) => r.scope === 'GLOBAL')!;
    const kr = rows.find((r) => r.scope === 'KR_APPLICABLE')!;
    expect([g.review_count, g.pos, g.neg]).toEqual([4, 2, 2]);
    expect([kr.review_count, kr.pos, kr.neg, kr.source_ids]).toEqual([2, 1, 1, ['s1', 's2']]);
  });
  it(`10. fewer than ${MIN_REVIEWS_FOR_DISPLAY} votes -> insufficient`, () => {
    const two = computeSnapshots([vote(1, 'POS'), vote(2, 'POS')]);
    expect(two.every((r) => r.insufficient)).toBe(true);
    const three = computeSnapshots([vote(1, 'POS'), vote(2, 'POS'), vote(3, 'POS')]);
    expect(three.find((r) => r.scope === 'GLOBAL')!.insufficient).toBe(false);
  });
  it('11. one review × dimension = one vote: a duplicate is refused', () => {
    expect(() => computeSnapshots([vote(1, 'POS'), vote(1, 'NEG')])).toThrow('duplicate vote');
  });
  it('12. rows follow the claim_dimension enum order, GLOBAL before KR_APPLICABLE; dimensions without votes have no rows', () => {
    const rows = computeSnapshots([vote(1, 'POS', { dimension: 'VALUE' }), vote(2, 'POS', { dimension: 'HANDLING' })]);
    expect(rows.map((r) => `${r.dimension}/${r.scope}`)).toEqual(['HANDLING/GLOBAL', 'HANDLING/KR_APPLICABLE', 'VALUE/GLOBAL', 'VALUE/KR_APPLICABLE']);
    expect([...DIMENSION_ORDER]).toEqual([...CLAIM_DIMENSION]);
  });
  it('13. source_ids are distinct and sorted; a missing source is skipped', () => {
    const rows = computeSnapshots([vote(1, 'POS', { source_id: 'z' }), vote(2, 'POS', { source_id: 'a' }), vote(3, 'POS', { source_id: null })]);
    expect(rows[0]!.source_ids).toEqual(['a', 'z']);
  });
});

describe('trim split (D-21)', () => {
  it('14. split explained by trims: each trim group unanimous, stances differ', () => {
    const [g] = computeSnapshots([vote(1, 'POS', { kr_trim_id: 't1' }), vote(2, 'POS', { kr_trim_id: 't1' }), vote(3, 'NEG', { kr_trim_id: 't2' }), vote(4, 'NEG', { kr_trim_id: 't2' })]);
    expect(g!.trim_split).toEqual([{ trim_id: 't1', pos: 2, neu: 0, neg: 0 }, { trim_id: 't2', pos: 0, neu: 0, neg: 2 }]);
    expect(trimExplained(g!)).toBe(true);
  });
  it('15. not explained when a trim group itself is split, or only one group has ≥2 votes', () => {
    const [mixed] = computeSnapshots([vote(1, 'POS', { kr_trim_id: 't1' }), vote(2, 'NEG', { kr_trim_id: 't1' }), vote(3, 'NEG', { kr_trim_id: 't2' }), vote(4, 'NEG', { kr_trim_id: 't2' })]);
    expect(trimExplained(mixed!)).toBe(false);
    const [single] = computeSnapshots([vote(1, 'POS', { kr_trim_id: 't1' }), vote(2, 'POS', { kr_trim_id: 't1' }), vote(3, 'NEG', { kr_trim_id: 't2' })]);
    expect(trimExplained(single!)).toBe(false);
  });
});
