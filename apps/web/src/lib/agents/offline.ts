// Offline extraction import (00 D-100): a Claude Code session (Max subscription, no API spend) read one ingested
// source and wrote the Entity Parser + Extractor answers to a JSON file. This replays that file through the normal
// extractSource path — same chunk cap, schema validation, evidence rules, transitions and workflow_runs rows — with
// model_id 'offline-session' and cost 0. Before the replay, claims are filtered by the D-100 checks: the source's
// rights allow use, the evidence paragraph exists, and the original excerpt is found in it (or a video note time).
// Claims enter as EXTRACTED (the review queue); approval stays with a person (rule 1).
import type { SupabaseClient } from '@supabase/supabase-js';
import { EntityParserOutput, ExtractorOutput } from '@carlens/schemas';
import { INGEST } from '../../../../../config/ingest';
import { locateExcerpt } from '../claims/assist';
import { extractSource, type ExtractOutcome } from './extractor';
import type { LlmCall } from './llm';

export const OFFLINE_MODEL_ID = 'offline-session';
const USABLE_RIGHTS = ['LINK_ONLY', 'LICENSED', 'OWN'];

export type OfflineFile = { source_id: string; entity: unknown; extraction: unknown; session_note?: string };
export type OfflineResult = { ok: false; reason: string } | { ok: true; outcome: ExtractOutcome; kept: number; dropped: { index: number; reason: string }[] };

export async function importOfflineExtraction(svc: SupabaseClient, file: OfflineFile, requestedBy: string | null = null): Promise<OfflineResult> {
  const entity = EntityParserOutput.safeParse(file.entity);
  if (!entity.success) return { ok: false, reason: `entity: ${entity.error.issues[0]?.message}` };
  const extraction = ExtractorOutput.safeParse(file.extraction);
  if (!extraction.success) return { ok: false, reason: `extraction: ${extraction.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}` };

  const { data: src } = await svc.from('sources').select('id,status,rights_status,raw_ref').eq('id', file.source_id).maybeSingle();
  if (!src) return { ok: false, reason: 'source not found' };
  if (!USABLE_RIGHTS.includes(src.rights_status as string)) return { ok: false, reason: `rights_status ${src.rights_status}: a person confirms rights first (D-31)` };
  const raw = await svc.storage.from(INGEST.RAW_BUCKET).download(String(src.raw_ref).replace(`${INGEST.RAW_BUCKET}/`, ''));
  if (raw.error || !raw.data) return { ok: false, reason: 'raw text missing (ingest first)' };
  const paras = (JSON.parse(await raw.data.text()) as { paragraphs: { n: number; text: string; t?: number }[] }).paragraphs;
  const byN = new Map(paras.map((p) => [String(p.n), p]));

  const dropped: { index: number; reason: string }[] = [];
  const claims = extraction.data.claims.filter((c, index) => {
    if (c.evidence.locator_type === 'TIMESTAMP') return true; // the extractor keeps it only at a noted time
    const p = byN.get(c.evidence.locator_value);
    if (c.evidence.locator_type !== 'PARAGRAPH' || !p) { dropped.push({ index, reason: `evidence ${c.evidence.locator_type} ${c.evidence.locator_value} not in the stored text` }); return false; }
    if (!locateExcerpt(p.text, c.original_excerpt)) { dropped.push({ index, reason: `excerpt not found in paragraph ${c.evidence.locator_value}` }); return false; }
    return true;
  });
  if (!claims.length) return { ok: false, reason: `no claim passed the checks (${dropped.length} dropped)` };

  // replay: the first extractor call gets the file's claims, later chunks none; the entity call gets the entity answer
  let extractCalls = 0;
  const replay: LlmCall = async (req) => {
    const isEntity = req.system.startsWith('Identify which vehicle generation');
    const out = isEntity ? entity.data : { ...extraction.data, claims: extractCalls++ === 0 ? claims : [] };
    return { text: JSON.stringify(out), inputTokens: 0, outputTokens: 0 };
  };
  const prev = process.env.LLM_MODEL_EXTRACT;
  process.env.LLM_MODEL_EXTRACT = OFFLINE_MODEL_ID;
  let outcome: ExtractOutcome;
  try { outcome = await extractSource(svc, replay, file.source_id, requestedBy); }
  finally { if (prev === undefined) delete process.env.LLM_MODEL_EXTRACT; else process.env.LLM_MODEL_EXTRACT = prev; }

  // mark the runs as offline (prompt_version suffix, the session note); cost is 0 from the price table
  const { data: runs } = await svc.from('workflow_runs').select('id,prompt_version,metrics').eq('entity_id', file.source_id).eq('model_id', OFFLINE_MODEL_ID);
  for (const r of (runs ?? []) as { id: string; prompt_version: string; metrics: Record<string, unknown> | null }[]) {
    if (r.prompt_version.endsWith('-offline')) continue;
    await svc.from('workflow_runs').update({ prompt_version: `${r.prompt_version}-offline`, metrics: { ...(r.metrics ?? {}), offline: true, session_note: file.session_note ?? null } }).eq('id', r.id);
  }
  return { ok: true, outcome, kept: claims.length, dropped };
}
