// transition() wrapper (T3.10, C-13). The DB function raises on a refused transition and rolls back its
// own work, so the refusal is logged here, in a separate write, as a workflow_runs row with status DENIED.
// The caller passes the client that matches the actor (D-22): user client for HUMAN, service client otherwise.
import type { SupabaseClient } from '@supabase/supabase-js';

export type EntityType = 'source' | 'review' | 'claim' | 'content';
export type Actor = 'HUMAN' | 'SERVICE_AGENT' | 'SYSTEM';
export type TransitionArgs = { entityType: EntityType; entityId: string; toState: string; actor: Actor; actorUserId?: string | null; note?: string | null };
export type TransitionResult = { ok: true; runId: string } | { ok: false; code: string; detail: string | null };

const KNOWN = ['TRANSITION_NOT_ALLOWED', 'HUMAN_APPROVAL_REQUIRED', 'VALID_APPROVAL_NOT_FOUND', 'PUBLISH_GATE_FAILED', 'VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND', 'CLAIM_IMMUTABLE'];

export async function transition(client: SupabaseClient, logClient: SupabaseClient, a: TransitionArgs): Promise<TransitionResult> {
  const { data, error } = await client.rpc('transition', {
    p_entity_type: a.entityType,
    p_entity_id: a.entityId,
    p_to_state: a.toState,
    p_actor: a.actor,
    p_actor_user_id: a.actorUserId ?? null,
    p_note: a.note ?? null,
  });
  if (!error) return { ok: true, runId: data as string };
  const code = KNOWN.includes(error.message) ? error.message : 'TRANSITION_ERROR';
  const detail = (error.details as string | null) ?? null;
  // separate write: the refused transaction is gone. actor_user_id only when it is a known user (FK).
  const { data: known } = a.actorUserId
    ? await logClient.from('users').select('id').eq('id', a.actorUserId).maybeSingle()
    : { data: null };
  await logClient.from('workflow_runs').insert({
    job_type: 'TRANSITION',
    entity_type: a.entityType,
    entity_id: a.entityId,
    to_state: a.toState,
    actor_type: a.actor,
    actor_user_id: known ? a.actorUserId : null,
    status: 'DENIED',
    ended_at: new Date().toISOString(),
    error: detail ? `${code}: ${detail}` : code,
    metrics: { requested_by: a.actorUserId ?? null, note: a.note ?? null },
  });
  return { ok: false, code, detail };
}
