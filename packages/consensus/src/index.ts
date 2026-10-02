// Deterministic consensus (CLAUDE.md rule 3, 00 §4). No LLM, no clock, no randomness: the same votes give the
// same rows, byte for byte. One review × dimension = one vote (review_dimension_votes view).
//   GLOBAL         every vote
//   KR_APPLICABLE  votes whose applicability is APPLICABLE or PARTIAL (PARTIAL counts as one, no weight);
//                  NOT_APPLICABLE and NULL (no confirmed mapping) are left out (C-05)
//   disagreement   gini_v1 = (1 − Σp²) / (2/3), stored with 4 decimals (numeric(5,4))
//   grade          the stored index rounded to 2 decimals, then 0.33 / 0.66 bands (D-05, D-06)
//   insufficient   review_count < MIN_REVIEWS_FOR_DISPLAY
//   trim_split     per mapped KR trim counts when votes span ≥ 2 KR trims (D-21)

export const ALGORITHM_VERSION = 'gini_v1';
export const MIN_REVIEWS_FOR_DISPLAY = 3; // 00 §4 MIN_REVIEWS_FOR_DISPLAY (also app_config, migration 0007)

// claim_dimension enum order (02 §2); a test checks it against @carlens/schemas
export const DIMENSION_ORDER = [
  'RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE',
  'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT',
] as const;
export type Dimension = (typeof DIMENSION_ORDER)[number];
export type Polarity = 'POS' | 'NEU' | 'NEG';
export type Applicability = 'APPLICABLE' | 'PARTIAL' | 'NOT_APPLICABLE';
export type Scope = 'GLOBAL' | 'KR_APPLICABLE';
export type Grade = 'AGREEMENT' | 'SOME_DISAGREEMENT' | 'DISAGREEMENT';

// One row of `review_dimension_votes` (02 §4) plus the review's source and its mapped KR trim.
export interface ReviewDimensionVote {
  review_id: string;
  generation_id: string;
  dimension: Dimension;
  polarity: Polarity;
  applicability: Applicability | null;
  claim_ids: string[];
  source_id: string | null;
  kr_trim_id: string | null;
}

export type TrimSplit = { trim_id: string; pos: number; neu: number; neg: number }[];

// One computed `consensus_snapshots` row (02 §3.2), before persistence.
export interface ConsensusSnapshotRow {
  generation_id: string;
  dimension: Dimension;
  scope: Scope;
  review_count: number;
  pos: number;
  neu: number;
  neg: number;
  disagreement_index: number | null;
  grade: Grade | null;
  insufficient: boolean;
  trim_split: TrimSplit | null;
  source_ids: string[];
  algorithm_version: string;
}

// round(num/den, places), half away from zero, exact on integers (num, den ≥ 0)
function roundRatio(num: number, den: number, places: number): number {
  const scale = 10 ** places;
  return Math.floor((num * scale * 2 + den) / (2 * den)) / scale;
}

// gini_v1 from counts as an exact fraction: 1.5 · (n² − Σc²) / n² = 3(n² − Σc²) / 2n²
export function giniV1(pos: number, neu: number, neg: number): number | null {
  const n = pos + neu + neg;
  if (n === 0) return null;
  return roundRatio(3 * (n * n - (pos * pos + neu * neu + neg * neg)), 2 * n * n, 4);
}

export function grade(index: number | null): Grade | null {
  if (index === null) return null;
  const r2 = roundRatio(Math.round(index * 10_000), 10_000, 2); // the stored 4-decimal value, rounded to 2
  if (r2 <= 0.33) return 'AGREEMENT';
  if (r2 <= 0.66) return 'SOME_DISAGREEMENT';
  return 'DISAGREEMENT';
}

function counts(vs: readonly ReviewDimensionVote[]) {
  return { pos: vs.filter((v) => v.polarity === 'POS').length, neu: vs.filter((v) => v.polarity === 'NEU').length, neg: vs.filter((v) => v.polarity === 'NEG').length };
}

function trimSplit(vs: readonly ReviewDimensionVote[]): TrimSplit | null {
  const byTrim = new Map<string, ReviewDimensionVote[]>();
  for (const v of vs) if (v.kr_trim_id) byTrim.set(v.kr_trim_id, [...(byTrim.get(v.kr_trim_id) ?? []), v]);
  if (byTrim.size < 2) return null;
  return [...byTrim.keys()].sort().map((trim_id) => ({ trim_id, ...counts(byTrim.get(trim_id)!) }));
}

// D-21: the GLOBAL split is "explained by trims" when every trim group with ≥ 2 votes is unanimous and the
// groups do not all share the same stance.
export function trimExplained(row: Pick<ConsensusSnapshotRow, 'grade' | 'trim_split'>): boolean {
  if (!row.trim_split || (row.grade !== 'SOME_DISAGREEMENT' && row.grade !== 'DISAGREEMENT')) return false;
  const groups = row.trim_split.filter((g) => g.pos + g.neu + g.neg >= 2);
  if (groups.length < 2) return false;
  const stance = (g: TrimSplit[number]) => (g.pos === g.pos + g.neu + g.neg ? 'POS' : g.neu === g.pos + g.neu + g.neg ? 'NEU' : g.neg === g.pos + g.neu + g.neg ? 'NEG' : null);
  const stances = groups.map(stance);
  return stances.every((s) => s !== null) && new Set(stances).size > 1;
}

function row(generation_id: string, dimension: Dimension, scope: Scope, vs: readonly ReviewDimensionVote[]): ConsensusSnapshotRow {
  const c = counts(vs);
  const index = giniV1(c.pos, c.neu, c.neg);
  return {
    generation_id, dimension, scope,
    review_count: vs.length, ...c,
    disagreement_index: index,
    grade: grade(index),
    insufficient: vs.length < MIN_REVIEWS_FOR_DISPLAY,
    trim_split: scope === 'GLOBAL' ? trimSplit(vs) : null,
    source_ids: [...new Set(vs.map((v) => v.source_id).filter((s): s is string => !!s))].sort(),
    algorithm_version: ALGORITHM_VERSION,
  };
}

// Rows for every (generation, dimension) that has at least one vote, both scopes, in a fixed order.
export function computeSnapshots(votes: readonly ReviewDimensionVote[]): ConsensusSnapshotRow[] {
  const seen = new Set<string>();
  for (const v of votes) {
    const k = `${v.review_id}|${v.dimension}`;
    if (seen.has(k)) throw new Error(`duplicate vote for review ${v.review_id} × ${v.dimension} (one review × dimension = one vote)`);
    seen.add(k);
    if (!DIMENSION_ORDER.includes(v.dimension)) throw new Error(`unknown dimension ${v.dimension}`);
  }
  const gens = [...new Set(votes.map((v) => v.generation_id))].sort();
  const out: ConsensusSnapshotRow[] = [];
  for (const g of gens) {
    for (const d of DIMENSION_ORDER) {
      const global = votes.filter((v) => v.generation_id === g && v.dimension === d);
      if (!global.length) continue;
      out.push(row(g, d, 'GLOBAL', global));
      out.push(row(g, d, 'KR_APPLICABLE', global.filter((v) => v.applicability === 'APPLICABLE' || v.applicability === 'PARTIAL')));
    }
  }
  return out;
}

// Stable serialization for byte comparison (fixtures, "two runs give the same bytes")
export function serialize(rows: readonly ConsensusSnapshotRow[]): string {
  return `${JSON.stringify(rows, null, 2)}\n`;
}
