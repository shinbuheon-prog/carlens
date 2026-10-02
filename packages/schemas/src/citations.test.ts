// Release test 8 (unit part): uncited sentences, made-up ids and banned phrasing are refused.
import { describe, expect, it } from 'vitest';
import { sentences, validateCitations, SECTION_KEYS } from './citations';
import { WRITER_SECTION_KEYS } from './agents';

const ok = { claimIds: ['c1', 'c2'], trimIds: ['t1'] };

describe('validateCitations', () => {
  it('passes cited sections', () => {
    expect(validateCitations([{ section_key: 'ride_consensus', text: '리뷰 4편 중 3편이 승차감을 긍정적으로 평가한다. 이견 지수는 0.38이다.', claim_ids: ['c1'], trim_ids: [] }], ok)).toEqual([]);
  });
  it('a section without ids fails on every sentence (test 8)', () => {
    const r = validateCitations([{ section_key: 'summary', text: '첫 문장이다. 둘째 문장이다.', claim_ids: [], trim_ids: [] }], ok);
    expect(r.map((x) => x.code)).toEqual(['UNCITED', 'UNCITED']);
  });
  it('made-up ids, banned phrasing, score words, unknown and duplicate sections fail', () => {
    const r = validateCitations([
      { section_key: 'nvh_consensus', text: '직접 타보니 조용하다.', claim_ids: ['c9'], trim_ids: [] },
      { section_key: 'value_consensus', text: '종합 점수로는 이 차가 승자다.', claim_ids: ['c1'], trim_ids: [] },
      { section_key: 'verdict', text: '추천한다.', claim_ids: ['c1'], trim_ids: [] },
      { section_key: 'kr_delta', text: '해외에서는 모두 좋다고 한다.', claim_ids: [], trim_ids: ['t1'] },
      { section_key: 'kr_delta', text: '차이가 있다.', claim_ids: [], trim_ids: ['t1'] },
    ], ok);
    expect(new Set(r.map((x) => x.code))).toEqual(new Set(['LINT_PHRASE', 'UNKNOWN_ID', 'SCORE_WORD', 'BAD_SECTION', 'DUPLICATE_SECTION']));
  });
  it('sentence split keeps decimals and splits on line breaks', () => {
    expect(sentences('지수는 0.74이다. 다음 문장!\n셋째')).toEqual(['지수는 0.74이다.', '다음 문장!', '셋째']);
  });
  it('section keys match the WriterOutput schema', () => {
    expect([...SECTION_KEYS]).toEqual([...WRITER_SECTION_KEYS]);
  });
});
