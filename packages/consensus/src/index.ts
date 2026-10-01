import type {
  ClaimDimension,
  ClaimPolarity,
  ConsensusScope,
  DimensionApplicability,
  DisagreementGrade,
} from '@carlens/schemas';

// One row of the `review_dimension_votes` view (02 §4).
export interface ReviewDimensionVote {
  review_id: string;
  generation_id: string;
  dimension: ClaimDimension;
  polarity: ClaimPolarity;
  applicability: DimensionApplicability | null;
  claim_ids: string[];
}

// One computed `consensus_snapshots` row (02 §3.2), before persistence.
export interface ConsensusSnapshotRow {
  generation_id: string;
  dimension: ClaimDimension;
  scope: ConsensusScope;
  review_count: number;
  pos: number;
  neu: number;
  neg: number;
  disagreement_index: number | null;
  grade: DisagreementGrade | null;
  insufficient: boolean;
  source_ids: string[];
}

// Deterministic, no LLM. Implemented in Session 6 (T6.1).
export function computeSnapshots(_votes: readonly ReviewDimensionVote[]): ConsensusSnapshotRow[] {
  throw new Error('NOT_IMPLEMENTED: computeSnapshots (Session 6)');
}
