import { z } from 'zod';
import { ClaimPolarity, ClaimType, GlobalDimension, ReviewMarket } from './enums';

// 02 §3.2 claims.original_excerpt / claim_evidence.excerpt; 00 §6 ORIGINAL_EXCERPT_MAX_CHARS
export const ORIGINAL_EXCERPT_MAX_CHARS = 200;
// 03 §4 ExtractorOutput.paraphrase_ko
export const PARAPHRASE_KO_MAX_CHARS = 200;
// prompts/entity_parser.md "evidence: short quote ≤120 chars" (D-04)
export const ENTITY_PARSER_EVIDENCE_MAX_CHARS = 120;

const Confidence = z.number().min(0).max(1);

export const LocatorType = z.enum(['PARAGRAPH', 'TIMESTAMP', 'QUOTE_HASH', 'PAGE']);
export type LocatorType = z.infer<typeof LocatorType>;

// 03 §4 ExtractorOutput. dimension is restricted to DIMENSIONS_GLOBAL:
// KR dimensions must never be extracted from review text.
export const ExtractorClaim = z.object({
  dimension: GlobalDimension,
  polarity: ClaimPolarity,
  intensity: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  claim_type: ClaimType,
  paraphrase_ko: z.string().min(1).max(PARAPHRASE_KO_MAX_CHARS),
  original_excerpt: z.string().max(ORIGINAL_EXCERPT_MAX_CHARS).nullable(),
  trim_dependent: z.boolean(),
  confidence: Confidence,
  evidence: z.object({
    locator_type: LocatorType,
    locator_value: z.string().min(1),
  }),
});
export type ExtractorClaim = z.infer<typeof ExtractorClaim>;

export const ExtractorOutput = z.object({
  review: z.object({
    generation_candidate: z.object({
      brand: z.string(),
      model: z.string(),
      code: z.string().nullable(),
    }),
    reviewed_trim_candidate: z.string().nullable(),
    market_code: ReviewMarket,
    summary: z.string(),
    test_conditions: z.record(z.string(), z.unknown()),
  }),
  claims: z.array(ExtractorClaim),
});
export type ExtractorOutput = z.infer<typeof ExtractorOutput>;

// prompts/writer.md rule 6
export const WRITER_SECTION_KEYS = [
  'summary', 'ride_consensus', 'handling_consensus', 'nvh_consensus',
  'powertrain_consensus', 'interior_consensus', 'infotainment_consensus',
  'value_consensus', 'disagreements', 'kr_delta', 'buyer_checklist',
] as const;
export const WriterSectionKey = z.enum(WRITER_SECTION_KEYS);
export type WriterSectionKey = z.infer<typeof WriterSectionKey>;

// 03 §4 WriterOutput. Sentence-level citation checks live in the citation
// validator (Session 9); this schema only fixes the shape.
export const WriterSection = z.object({
  section_key: WriterSectionKey,
  text: z.string().min(1),
  claim_ids: z.array(z.uuid()),
  trim_ids: z.array(z.uuid()),
});
export type WriterSection = z.infer<typeof WriterSection>;

export const WriterOutput = z.object({
  sections: z.array(WriterSection),
});
export type WriterOutput = z.infer<typeof WriterOutput>;

// prompts/entity_parser.md output is canonical (00 "Session 0 결정" D-04 / C-07).
export const EntityParserOutput = z.object({
  brand: z.string(),
  model: z.string(),
  generation_code: z.string().nullable(),
  reviewed_trim: z.string().nullable(),
  market_code: ReviewMarket,
  confidence: Confidence,
  evidence: z.string().max(ENTITY_PARSER_EVIDENCE_MAX_CHARS),
});
export type EntityParserOutput = z.infer<typeof EntityParserOutput>;
