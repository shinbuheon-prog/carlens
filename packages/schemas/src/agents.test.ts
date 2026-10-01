import { describe, expect, it } from 'vitest';
import { DIMENSIONS_KR } from './enums';
import { EntityParserOutput, ExtractorOutput, WriterOutput } from './agents';

const claim = {
  dimension: 'RIDE',
  polarity: 'POS',
  intensity: 2,
  claim_type: 'OPINION',
  paraphrase_ko: '리뷰어는 승차감이 편안하다고 평가한다.',
  original_excerpt: null,
  trim_dependent: true,
  confidence: 0.9,
  evidence: { locator_type: 'PARAGRAPH', locator_value: '2' },
};

const extractor = {
  review: {
    generation_candidate: { brand: 'BMW', model: '5 Series', code: 'G60' },
    reviewed_trim_candidate: null,
    market_code: 'US',
    summary: 'synthetic',
    test_conditions: {},
  },
  claims: [claim],
};

describe('ExtractorOutput', () => {
  it('accepts a valid payload', () => {
    expect(ExtractorOutput.safeParse(extractor).success).toBe(true);
  });

  it.each(DIMENSIONS_KR)('rejects KR dimension %s', (dimension) => {
    const r = ExtractorOutput.safeParse({ ...extractor, claims: [{ ...claim, dimension }] });
    expect(r.success).toBe(false);
  });

  it('rejects paraphrase_ko over 200 chars', () => {
    const r = ExtractorOutput.safeParse({
      ...extractor,
      claims: [{ ...claim, paraphrase_ko: '가'.repeat(201) }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects original_excerpt over 200 chars', () => {
    const r = ExtractorOutput.safeParse({
      ...extractor,
      claims: [{ ...claim, original_excerpt: 'a'.repeat(201) }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects intensity outside 1..3 and confidence outside 0..1', () => {
    expect(ExtractorOutput.safeParse({ ...extractor, claims: [{ ...claim, intensity: 4 }] }).success).toBe(false);
    expect(ExtractorOutput.safeParse({ ...extractor, claims: [{ ...claim, confidence: 1.1 }] }).success).toBe(false);
  });

  it('rejects a review market outside KR/US/UK/DE', () => {
    const r = ExtractorOutput.safeParse({ ...extractor, review: { ...extractor.review, market_code: 'JP' } });
    expect(r.success).toBe(false);
  });
});

describe('WriterOutput', () => {
  const section = {
    section_key: 'summary',
    text: '리뷰 8편 중 6편이 승차감을 긍정적으로 평가한다.',
    claim_ids: ['00000000-0000-4000-8000-000000000001'],
    trim_ids: [],
  };

  it('accepts a valid payload', () => {
    expect(WriterOutput.safeParse({ sections: [section] }).success).toBe(true);
  });

  it('rejects an unknown section_key', () => {
    expect(WriterOutput.safeParse({ sections: [{ ...section, section_key: 'winner' }] }).success).toBe(false);
  });

  it('rejects non-uuid claim ids', () => {
    expect(WriterOutput.safeParse({ sections: [{ ...section, claim_ids: ['c1'] }] }).success).toBe(false);
  });
});

describe('EntityParserOutput', () => {
  const parsed = {
    brand: 'Mercedes-Benz',
    model: 'E-Class',
    generation_code: 'W214',
    reviewed_trim: null,
    market_code: 'DE',
    confidence: 0.6,
    evidence: 'synthetic quote',
  };

  it('accepts a valid payload', () => {
    expect(EntityParserOutput.safeParse(parsed).success).toBe(true);
  });

  it('rejects evidence over 120 chars', () => {
    expect(EntityParserOutput.safeParse({ ...parsed, evidence: 'a'.repeat(121) }).success).toBe(false);
  });
});
