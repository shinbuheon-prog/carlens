// Offline Writer (00 D-118 OFFLINE_WRITER): a Claude Code session (Max subscription, no API spend) writes the page
// draft from the exported Writer input. The file is replayed through the normal createDraft path — same input rebuilt
// from the *_preview views at import time, same WriterOutput schema, same citation / kr_delta checks (rule 4, 05 §3),
// same transitions and workflow_runs rows — with model_id 'offline-session' (cost 0) and a '-offline' prompt version.
// A sentence that cites a claim which is no longer approved fails the check, exactly as with the API Writer.
// The draft lands in DRAFT; FACT_CHECK, approval (HUMAN + approvals hash) and publishing stay as they are.
import type { SupabaseClient } from '@supabase/supabase-js';
import { WriterOutput } from '@carlens/schemas';
import { createDraft, pagePlan, type DraftInput } from '../content/service';
import { buildWriterInput, type WriterInput } from './writer';
import type { LlmCall } from './llm';
import { OFFLINE_MODEL_ID } from './offline';

export type WriterExport = { page_type: DraftInput['page_type']; generations: string[]; canonical_path: string; title: string; input: WriterInput };
export type OfflineDraftFile = { page_type: DraftInput['page_type']; generations: string[]; writer_output: unknown; session_note?: string };

export async function exportWriterInput(svc: SupabaseClient, i: DraftInput): Promise<{ ok: true; value: WriterExport } | { ok: false; message: string }> {
  const plan = await pagePlan(svc, i);
  if ('ok' in plan) return { ok: false, message: plan.message };
  const input = await buildWriterInput(svc, i.page_type, plan.ids);
  if (!input.claims.length) return { ok: false, message: 'no approved claims to write from (approve claims in /admin/claims first)' };
  return { ok: true, value: { page_type: i.page_type, generations: plan.slugs, canonical_path: plan.path, title: plan.title, input } };
}

export async function importOfflineDraft(svc: SupabaseClient, file: OfflineDraftFile, requestedBy: string | null = null) {
  const parsed = WriterOutput.safeParse(file.writer_output);
  if (!parsed.success) return { ok: false as const, status: 422, code: 'VALIDATION_FAILED', message: `writer_output: ${parsed.error.issues.slice(0, 3).map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}` };
  const replay: LlmCall = async () => ({ text: JSON.stringify(parsed.data), inputTokens: 0, outputTokens: 0 });
  const prev = process.env.LLM_MODEL_WRITE;
  process.env.LLM_MODEL_WRITE = OFFLINE_MODEL_ID;
  let r: Awaited<ReturnType<typeof createDraft>>;
  try { r = await createDraft(svc, replay, { page_type: file.page_type, generations: file.generations }, requestedBy); }
  finally { if (prev === undefined) delete process.env.LLM_MODEL_WRITE; else process.env.LLM_MODEL_WRITE = prev; }
  // mark this import's WRITE runs as offline (prompt_version suffix, the session note); cost is 0 from the price table
  const { data: runs } = await svc.from('workflow_runs').select('id,prompt_version,metrics').eq('job_type', 'WRITE').eq('model_id', OFFLINE_MODEL_ID).not('prompt_version', 'like', '%-offline');
  for (const x of (runs ?? []) as { id: string; prompt_version: string; metrics: Record<string, unknown> | null }[]) {
    await svc.from('workflow_runs').update({ prompt_version: `${x.prompt_version}-offline`, metrics: { ...(x.metrics ?? {}), offline: true, session_note: file.session_note ?? null } }).eq('id', x.id);
  }
  return r;
}
