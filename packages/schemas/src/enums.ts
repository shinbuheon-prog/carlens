import { z } from 'zod';

// Source of truth: docs/02_DATA_MODEL.md §2. enums.test.ts parses that section
// and fails if any value list below drifts from it.

export const CLAIM_DIMENSION = [
  'RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY',
  'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE',
  'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT',
] as const;
export const CLAIM_POLARITY = ['POS', 'NEU', 'NEG'] as const;
export const CLAIM_TYPE = ['FACT', 'OPINION', 'COMPARISON'] as const;
export const CLAIM_STATUS = ['EXTRACTED', 'APPROVED', 'REJECTED'] as const;
export const RIGHTS_STATUS = ['UNKNOWN', 'LINK_ONLY', 'LICENSED', 'OWN', 'RESTRICTED'] as const;
export const INGESTION_METHOD = ['ARTICLE', 'MANUAL_NOTE', 'MANUAL_TEXT'] as const;
export const SOURCE_TYPE = ['ARTICLE', 'VIDEO', 'OFFICIAL', 'NEWS', 'RECALL'] as const;
export const SOURCE_STATUS = ['NEW', 'RIGHTS_CHECK', 'INGESTED', 'EXTRACTED', 'ARCHIVED'] as const;
export const REVIEW_STATUS = ['EXTRACTED', 'MATCHED', 'NEEDS_HUMAN', 'MAPPED'] as const;
export const TRIM_EQUIVALENCE = ['SAME', 'CLOSE', 'DIFFERENT_POWERTRAIN', 'NOT_SOLD', 'UNKNOWN'] as const;
export const DIMENSION_APPLICABILITY = ['APPLICABLE', 'PARTIAL', 'NOT_APPLICABLE'] as const;
export const VERIFICATION_RESULT = ['VERIFIED', 'CONFLICT', 'UNVERIFIABLE'] as const;
export const VERIFICATION_METHOD = ['OEM_DOC', 'OFFICIAL_SPEC', 'HUMAN'] as const;
export const CONSENSUS_SCOPE = ['GLOBAL', 'KR_APPLICABLE'] as const;
export const CONTENT_STATUS = [
  'IDEA', 'INGESTED', 'DRAFT', 'FACT_CHECK', 'RIGHTS_CHECK', 'REVIEW_REQUIRED',
  'APPROVED', 'SCHEDULED', 'PUBLISHED', 'UPDATE_REQUIRED', 'ARCHIVED',
] as const;
export const PAGE_TYPE = ['VEHICLE_HUB', 'GLOBAL_REVIEWS', 'COMPARE'] as const;
export const APP_ROLE = ['ADMIN', 'EDITOR', 'SERVICE_AGENT'] as const;
export const ACTOR_TYPE = ['HUMAN', 'SERVICE_AGENT', 'SYSTEM'] as const;
export const APPROVAL_DECISION = ['APPROVE', 'REJECT'] as const;
export const EVENT_NAME = [
  'VIEW', 'WEIGHT_CHANGE', 'CLAIM_CLICK', 'SOURCE_CLICK', 'OUTBOUND_CLICK',
  // Phase 2 Discovery (0018, 02 §3.4)
  'DISCOVER_VIEW', 'CARD_IMPRESSION', 'VEHICLE_OPEN', 'SAVE', 'UNSAVE', 'NEXT_CAR_CLICK', 'GARAGE_VIEW', 'GARAGE_COMPARE_START',
] as const;

// Phase 2 (0018): text CHECK values, not enums (C-08 style)
export const VEHICLE_TIER = ['TIER_A', 'TIER_B'] as const;
export const DISCOVERY_EDGE_TYPE = ['SAME_SEGMENT', 'PRICE_NEIGHBOR', 'ASPIRATIONAL', 'ALTERNATIVE'] as const;
export const GARAGE_SURFACE = ['DISCOVER', 'VEHICLE_HUB', 'COMPARE', 'GARAGE', 'NEXT_CAR'] as const;
export const PUBLICATION_CHANNEL = ['WEB'] as const;

export const ClaimDimension = z.enum(CLAIM_DIMENSION);
export const ClaimPolarity = z.enum(CLAIM_POLARITY);
export const ClaimType = z.enum(CLAIM_TYPE);
export const ClaimStatus = z.enum(CLAIM_STATUS);
export const RightsStatus = z.enum(RIGHTS_STATUS);
export const IngestionMethod = z.enum(INGESTION_METHOD);
export const SourceType = z.enum(SOURCE_TYPE);
export const SourceStatus = z.enum(SOURCE_STATUS);
export const ReviewStatus = z.enum(REVIEW_STATUS);
export const TrimEquivalence = z.enum(TRIM_EQUIVALENCE);
export const DimensionApplicability = z.enum(DIMENSION_APPLICABILITY);
export const VerificationResult = z.enum(VERIFICATION_RESULT);
export const VerificationMethod = z.enum(VERIFICATION_METHOD);
export const ConsensusScope = z.enum(CONSENSUS_SCOPE);
export const ContentStatus = z.enum(CONTENT_STATUS);
export const PageType = z.enum(PAGE_TYPE);
export const AppRole = z.enum(APP_ROLE);
export const ActorType = z.enum(ACTOR_TYPE);
export const ApprovalDecision = z.enum(APPROVAL_DECISION);
export const EventName = z.enum(EVENT_NAME);
export const PublicationChannel = z.enum(PUBLICATION_CHANNEL);

export type ClaimDimension = z.infer<typeof ClaimDimension>;
export type ClaimPolarity = z.infer<typeof ClaimPolarity>;
export type ClaimType = z.infer<typeof ClaimType>;
export type ClaimStatus = z.infer<typeof ClaimStatus>;
export type RightsStatus = z.infer<typeof RightsStatus>;
export type IngestionMethod = z.infer<typeof IngestionMethod>;
export type SourceType = z.infer<typeof SourceType>;
export type SourceStatus = z.infer<typeof SourceStatus>;
export type ReviewStatus = z.infer<typeof ReviewStatus>;
export type TrimEquivalence = z.infer<typeof TrimEquivalence>;
export type DimensionApplicability = z.infer<typeof DimensionApplicability>;
export type VerificationResult = z.infer<typeof VerificationResult>;
export type VerificationMethod = z.infer<typeof VerificationMethod>;
export type ConsensusScope = z.infer<typeof ConsensusScope>;
export type ContentStatus = z.infer<typeof ContentStatus>;
export type PageType = z.infer<typeof PageType>;
export type AppRole = z.infer<typeof AppRole>;
export type ActorType = z.infer<typeof ActorType>;
export type ApprovalDecision = z.infer<typeof ApprovalDecision>;
export type EventName = z.infer<typeof EventName>;
export type PublicationChannel = z.infer<typeof PublicationChannel>;

// Keyed by the Postgres type name, so the test can compare against 02 §2 directly.
export const DB_ENUMS = {
  claim_dimension: CLAIM_DIMENSION,
  claim_polarity: CLAIM_POLARITY,
  claim_type: CLAIM_TYPE,
  claim_status: CLAIM_STATUS,
  rights_status: RIGHTS_STATUS,
  ingestion_method: INGESTION_METHOD,
  source_type: SOURCE_TYPE,
  source_status: SOURCE_STATUS,
  review_status: REVIEW_STATUS,
  trim_equivalence: TRIM_EQUIVALENCE,
  dimension_applicability: DIMENSION_APPLICABILITY,
  verification_result: VERIFICATION_RESULT,
  verification_method: VERIFICATION_METHOD,
  consensus_scope: CONSENSUS_SCOPE,
  content_status: CONTENT_STATUS,
  page_type: PAGE_TYPE,
  app_role: APP_ROLE,
  actor_type: ACTOR_TYPE,
  approval_decision: APPROVAL_DECISION,
  event_name: EVENT_NAME,
  publication_channel: PUBLICATION_CHANNEL,
} as const satisfies Record<string, readonly string[]>;

// 00_DECISIONS §4 DIMENSIONS_GLOBAL / DIMENSIONS_KR
export const DIMENSIONS_GLOBAL = [
  'RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY',
  'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE',
] as const satisfies readonly ClaimDimension[];
export const DIMENSIONS_KR = [
  'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT',
] as const satisfies readonly ClaimDimension[];
export const GlobalDimension = z.enum(DIMENSIONS_GLOBAL);
export type GlobalDimension = z.infer<typeof GlobalDimension>;

// 00_DECISIONS §1 V1_REVIEW_MARKETS
export const REVIEW_MARKETS = ['KR', 'US', 'UK', 'DE'] as const;
export const ReviewMarket = z.enum(REVIEW_MARKETS);
export type ReviewMarket = z.infer<typeof ReviewMarket>;

// 00_DECISIONS "Session 0 결정" D-05 DISAGREEMENT_GRADE_CODES
export const DISAGREEMENT_GRADE = ['AGREEMENT', 'SOME_DISAGREEMENT', 'DISAGREEMENT'] as const;
export const DisagreementGrade = z.enum(DISAGREEMENT_GRADE);
export type DisagreementGrade = z.infer<typeof DisagreementGrade>;
