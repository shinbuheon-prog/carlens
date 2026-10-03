// T6.3: read votes for one generation, compute snapshot rows (pure), store them atomically
// (replace_consensus_snapshots, migration 0014) and log a workflow_runs row. Used by scripts/recompute.ts and the
// admin API. The client is any Supabase client with service-role rights (structural type: no SDK dependency here).
import { computeSnapshots, ALGORITHM_VERSION, type ConsensusSnapshotRow, type ReviewDimensionVote } from './index.ts';

// minimal shape of the Supabase client used here
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any };

export type RecomputeResult = { ok: true; generation_id: string; as_of: string; rows: ConsensusSnapshotRow[]; stored: number } | { ok: false; code: string; message: string };

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

export async function loadVotes(db: Db, generationId: string): Promise<ReviewDimensionVote[]> {
  const votes = (await must(db.from('review_dimension_votes').select('review_id,generation_id,dimension,polarity,applicability,claim_ids').eq('generation_id', generationId), 'votes')) as Omit<ReviewDimensionVote, 'source_id' | 'kr_trim_id'>[];
  const reviews = (await must(db.from('reviews').select('id,source_id,reviewed_trim_id').eq('generation_id', generationId), 'reviews')) as { id: string; source_id: string | null; reviewed_trim_id: string | null }[];
  const trimIds = [...new Set(reviews.map((r) => r.reviewed_trim_id).filter((t): t is string => !!t))];
  const maps = trimIds.length
    ? ((await must(db.from('trim_mappings').select('review_trim_id,kr_trim_id').eq('status', 'CONFIRMED').in('review_trim_id', trimIds), 'mappings')) as { review_trim_id: string; kr_trim_id: string }[])
    : [];
  const byReview = new Map(reviews.map((r) => [r.id, r]));
  const krOf = new Map(maps.map((m) => [m.review_trim_id, m.kr_trim_id]));
  return votes.map((v) => {
    const r = byReview.get(v.review_id);
    return { ...v, claim_ids: [...v.claim_ids].sort(), source_id: r?.source_id ?? null, kr_trim_id: r?.reviewed_trim_id ? krOf.get(r.reviewed_trim_id) ?? null : null };
  });
}

export async function recomputeGeneration(db: Db, generationId: string, asOf: string, requestedBy: string | null = null): Promise<RecomputeResult> {
  const started = Date.now();
  try {
    const rows = computeSnapshots(await loadVotes(db, generationId));
    const stored = (await must(db.rpc('replace_consensus_snapshots', { p_generation_id: generationId, p_as_of: asOf, p_rows: rows }), 'replace_consensus_snapshots')) as number;
    await db.from('workflow_runs').insert({
      job_type: 'CONSENSUS_RECOMPUTE', entity_type: 'generation', entity_id: generationId, actor_type: 'SYSTEM', status: 'SUCCEEDED',
      latency_ms: Date.now() - started, ended_at: new Date().toISOString(),
      metrics: { as_of: asOf, rows: rows.length, algorithm_version: ALGORITHM_VERSION, requested_by: requestedBy },
    });
    return { ok: true, generation_id: generationId, as_of: asOf, rows, stored };
  } catch (e) {
    await db.from('workflow_runs').insert({
      job_type: 'CONSENSUS_RECOMPUTE', entity_type: 'generation', entity_id: generationId, actor_type: 'SYSTEM', status: 'FAILED',
      latency_ms: Date.now() - started, ended_at: new Date().toISOString(), error: (e as Error).message, metrics: { as_of: asOf, requested_by: requestedBy },
    });
    return { ok: false, code: 'RECOMPUTE_FAILED', message: (e as Error).message };
  }
}
