// Bounded agent calls (CLAUDE.md rule 11, 03 §4, D-13): before every call the source's previous agent calls and
// cost are read from workflow_runs; at MAX_AGENT_CALLS_PER_SOURCE no call is made. Each attempt (retries included)
// is one workflow_runs row with model_id, prompt_version, tokens, latency_ms, cost_usd, status, error.
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { AGENT_LIMITS } from '../../../../../config/agents';
import { costUsd } from '../../../../../config/model-pricing';
import { loadPrompt } from './prompts';
import { parseJsonOutput, type LlmCall, type LlmRequest } from './llm';

// per-source agent jobs (counted against MAX_AGENT_CALLS_PER_SOURCE); WRITE runs per content (retries only)
export const AGENT_JOB_TYPES = ['ENTITY_PARSE', 'EXTRACT'] as const;
export type AgentJob = (typeof AGENT_JOB_TYPES)[number] | 'WRITE' | 'PLATE_DETECT';

export type AgentUsage = { calls: number; costUsd: number; unpriced: number };

export async function sourceUsage(svc: SupabaseClient, sourceId: string): Promise<AgentUsage> {
  const { data, error } = await svc.from('workflow_runs').select('cost_usd').eq('entity_type', 'source').eq('entity_id', sourceId).in('job_type', [...AGENT_JOB_TYPES]);
  if (error) throw new Error(`workflow_runs: ${error.message}`);
  const rows = (data ?? []) as { cost_usd: number | null }[];
  return { calls: rows.length, costUsd: rows.reduce((s, r) => s + Number(r.cost_usd ?? 0), 0), unpriced: rows.filter((r) => r.cost_usd == null).length };
}

export type AgentResult<T> =
  | { ok: true; value: T; runId: string; attempts: number }
  | { ok: false; reason: 'CALL_CAP' | 'RETRIES_EXHAUSTED' | 'LLM_ERROR'; detail: string; attempts: number };

export async function callAgent<S extends z.ZodType>(opts: {
  svc: SupabaseClient; llm: LlmCall; agent: 'entity_parser' | 'extractor' | 'writer' | 'plate_detector'; job: AgentJob; sourceId: string;
  entityType?: 'source' | 'content' | 'vehicle_image'; // 'content': the Writer, 'vehicle_image': the plate detector (no per-source cap; retries still bounded)
  images?: LlmRequest['images'];
  input: string; schema: S; maxTokens: number; requestedBy: string | null; chunk?: { index: number; of: number };
}): Promise<AgentResult<z.infer<S>>> {
  const prompt = loadPrompt(opts.agent);
  const model = process.env[prompt.modelEnv] ?? '';
  const inputHash = createHash('sha256').update(`${prompt.version}\n${opts.input}`).digest('hex');
  let lastError = '';
  for (let attempt = 1; attempt <= AGENT_LIMITS.MAX_RETRIES + 1; attempt++) {
    const perSource = (opts.entityType ?? 'source') === 'source';
    const usage = perSource ? await sourceUsage(opts.svc, opts.sourceId) : { calls: 0, costUsd: 0, unpriced: 0 };
    if (perSource && usage.calls >= AGENT_LIMITS.MAX_AGENT_CALLS_PER_SOURCE) {
      return { ok: false, reason: 'CALL_CAP', detail: `${usage.calls} agent calls already made for this source (cap ${AGENT_LIMITS.MAX_AGENT_CALLS_PER_SOURCE})`, attempts: attempt - 1 };
    }
    if (!model) return { ok: false, reason: 'LLM_ERROR', detail: `${prompt.modelEnv} is not set`, attempts: attempt - 1 };
    const started = Date.now();
    let inTok = 0, outTok = 0, status = 'FAILED', error: string | null = null, value: unknown = null;
    try {
      const res = await opts.llm({ model, system: prompt.system, user: opts.input, temperature: prompt.temperature, maxTokens: opts.maxTokens, ...(opts.images ? { images: opts.images } : {}) });
      inTok = res.inputTokens; outTok = res.outputTokens;
      const parsed = opts.schema.safeParse(parseJsonOutput(res.text));
      if (parsed.success) { status = 'SUCCEEDED'; value = parsed.data; }
      else error = `VALIDATION_FAILED: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`;
    } catch (e) {
      error = e instanceof SyntaxError ? `VALIDATION_FAILED: output is not JSON (${e.message})` : `LLM_ERROR: ${(e as Error).message}`;
    }
    const cost = costUsd(model, inTok, outTok);
    const total = usage.costUsd + (cost ?? 0);
    const { data: run } = await opts.svc.from('workflow_runs').insert({
      job_type: opts.job, entity_type: opts.entityType ?? 'source', entity_id: opts.sourceId, actor_type: 'SERVICE_AGENT',
      model_provider: 'anthropic', model_id: model, prompt_version: `${prompt.agent}@${prompt.version}`, input_hash: inputHash,
      input_tokens: inTok, output_tokens: outTok, latency_ms: Date.now() - started, cost_usd: cost, status,
      ended_at: new Date().toISOString(), error,
      metrics: {
        attempt, requested_by: opts.requestedBy, ...(opts.chunk ? { chunk: opts.chunk } : {}),
        ...(cost == null ? { pricing: '단가 미등록' } : {}),
        ...(total > AGENT_LIMITS.COST_ALERT_USD_PER_SOURCE ? { cost_alert: `source total $${total.toFixed(4)} > $${AGENT_LIMITS.COST_ALERT_USD_PER_SOURCE}` } : {}),
      },
    }).select('id').single();
    if (status === 'SUCCEEDED') return { ok: true, value: value as z.infer<S>, runId: (run?.id as string) ?? '', attempts: attempt };
    lastError = error ?? 'unknown';
    if (lastError.startsWith('LLM_ERROR')) return { ok: false, reason: 'LLM_ERROR', detail: lastError, attempts: attempt };
  }
  return { ok: false, reason: 'RETRIES_EXHAUSTED', detail: lastError, attempts: AGENT_LIMITS.MAX_RETRIES + 1 };
}
