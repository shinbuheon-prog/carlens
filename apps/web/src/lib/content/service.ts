// Content flow (Session 9, 02 §6): IDEA -> INGESTED (SYSTEM) -> DRAFT (SERVICE_AGENT, Writer) -> FACT_CHECK (SYSTEM,
// citations re-checked) -> RIGHTS_CHECK -> REVIEW_REQUIRED (HUMAN) -> APPROVED (HUMAN + approvals hash, ADMIN)
// -> SCHEDULED (HUMAN) -> PUBLISHED (SYSTEM, check_publish_gate in the DB). Nothing skips a state.
import type { SupabaseClient } from '@supabase/supabase-js';
import { validateCitations, type Section } from '@carlens/schemas/citations';
import { transition } from '../db/transition';
import { buildWriterInput, runWriter } from '../agents/writer';
import type { LlmCall } from '../agents/llm';

type Err = { ok: false; status: number; code: string; message: string; details?: unknown };
const err = (status: number, code: string, message: string, details?: unknown): Err => ({ ok: false, status, code, message, details });
const tErr = (t: { code: string; detail: string | null }): Err => err(t.code === 'FORBIDDEN' ? 403 : t.code === 'NOT_FOUND' ? 404 : 409, t.code, t.detail ?? t.code, t.code === 'PUBLISH_GATE_FAILED' && t.detail ? safeJson(t.detail) : undefined);
function safeJson(s: string): unknown { try { return JSON.parse(s); } catch { return s; } }

export type DraftInput = { page_type: 'VEHICLE_HUB' | 'GLOBAL_REVIEWS' | 'COMPARE'; generations: string[] };

export async function pagePlan(svc: SupabaseClient, i: DraftInput): Promise<{ ids: string[]; slugs: string[]; path: string; slug: string; title: string } | Err> {
  const slugs = i.page_type === 'COMPARE' ? [...new Set(i.generations)].sort() : i.generations.slice(0, 1);
  if (i.page_type === 'COMPARE' ? slugs.length !== 2 : slugs.length !== 1) return err(422, 'VALIDATION_FAILED', i.page_type === 'COMPARE' ? 'COMPARE needs two different generations' : 'one generation');
  const { data } = await svc.from('v_vehicle_hub_preview').select('generation_id,generation_slug,generation_code,brand_slug,model_slug,brand_name,brand_name_ko,model_name,model_name_ko').in('generation_slug', slugs);
  const rows = slugs.map((s) => (data ?? []).find((g) => g.generation_slug === s));
  if (rows.some((r) => !r)) return err(404, 'NOT_FOUND', `generation ${slugs.join(', ')}`);
  const name = (g: (typeof rows)[number]) => `${g!.brand_name_ko ?? g!.brand_name} ${g!.model_name_ko ?? g!.model_name} ${g!.generation_code}`;
  const g0 = rows[0]!;
  if (i.page_type === 'COMPARE') return { ids: rows.map((r) => r!.generation_id as string), slugs, path: `/compare/${slugs[0]}-vs-${slugs[1]}`, slug: `${slugs[0]}-vs-${slugs[1]}`, title: `${name(rows[0])} vs ${name(rows[1])}` };
  const base = `/cars/${g0.brand_slug}/${g0.model_slug}`;
  return i.page_type === 'GLOBAL_REVIEWS'
    ? { ids: [g0.generation_id as string], slugs, path: `${base}/global-reviews`, slug: `${g0.model_slug}-global-reviews`, title: `${name(g0)} 해외·국내 리뷰` }
    : { ids: [g0.generation_id as string], slugs, path: base, slug: g0.model_slug as string, title: name(g0) };
}

// T9.3: create (or regenerate) the draft. The editor asks; the Writer runs as SERVICE_AGENT on the service client.
export async function createDraft(svc: SupabaseClient, llm: LlmCall, i: DraftInput, requestedBy: string | null): Promise<{ ok: true; content_id: string; status: 'DRAFT'; version: number; canonical_path: string } | Err> {
  if (!['VEHICLE_HUB', 'GLOBAL_REVIEWS', 'COMPARE'].includes(i.page_type)) return err(422, 'VALIDATION_FAILED', 'page_type must be VEHICLE_HUB, GLOBAL_REVIEWS or COMPARE');
  const plan = await pagePlan(svc, i);
  if ('ok' in plan) return plan;
  let { data: c } = await svc.from('contents').select('id,status,version').eq('canonical_path', plan.path).maybeSingle();
  if (!c) {
    const ins = await svc.from('contents').insert({ page_type: i.page_type, generation_ids: plan.ids, slug: plan.slug, canonical_path: plan.path, title: plan.title, body: { sections: [] } }).select('id,status,version').single();
    if (ins.error) return err(500, 'DB_ERROR', ins.error.message);
    c = ins.data;
  }
  const id = c!.id as string;
  if (c!.status === 'IDEA') {
    const t = await transition(svc, svc, { entityType: 'content', entityId: id, toState: 'INGESTED', actor: 'SYSTEM', note: 'inputs collected' });
    if (!t.ok) return tErr(t);
  } else if (c!.status !== 'INGESTED' && c!.status !== 'DRAFT') {
    return err(409, 'TRANSITION_NOT_ALLOWED', `content is ${c!.status}; move it back to DRAFT first`);
  }
  const input = await buildWriterInput(svc, i.page_type, plan.ids);
  const w = await runWriter(svc, llm, id, input, requestedBy);
  if (!w.ok) return err(w.status, w.code, w.message, w.issues);
  const version = c!.status === 'DRAFT' ? (c!.version as number) + 1 : (c!.version as number);
  const up = await svc.from('contents').update({ body: { sections: w.sections }, version, title: plan.title, generated_by_run: w.runId || null, preview_token: null }).eq('id', id);
  if (up.error) return err(500, 'DB_ERROR', up.error.message);
  await svc.from('content_claims').delete().eq('content_id', id);
  const links = w.sections.flatMap((s) => [...new Set(s.claim_ids)].map((claim_id, ordinal) => ({ content_id: id, claim_id, section_key: s.section_key, ordinal })));
  if (links.length) {
    const cc = await svc.from('content_claims').insert(links);
    if (cc.error) return err(500, 'DB_ERROR', cc.error.message);
  }
  if (c!.status !== 'DRAFT') {
    const t = await transition(svc, svc, { entityType: 'content', entityId: id, toState: 'DRAFT', actor: 'SERVICE_AGENT', note: `writer v${version}` });
    if (!t.ok) return tErr(t);
  }
  return { ok: true, content_id: id, status: 'DRAFT', version, canonical_path: plan.path };
}

// Re-check the stored body against its content_claims and the generation trims (also used before FACT_CHECK).
export async function recheckCitations(svc: SupabaseClient, id: string) {
  const { data: c } = await svc.from('contents').select('body,generation_ids').eq('id', id).single();
  const { data: cc } = await svc.from('content_claims').select('claim_id').eq('content_id', id);
  const { data: t } = await svc.from('trims').select('id').in('generation_id', (c?.generation_ids as string[]) ?? []);
  return validateCitations(((c?.body as { sections?: Section[] })?.sections ?? []), { claimIds: (cc ?? []).map((x) => x.claim_id as string), trimIds: (t ?? []).map((x) => x.id as string) });
}

const HUMAN_TARGETS: Record<string, string[]> = {
  FACT_CHECK: ['RIGHTS_CHECK', 'DRAFT'], RIGHTS_CHECK: ['REVIEW_REQUIRED', 'DRAFT'], REVIEW_REQUIRED: ['DRAFT'],
  APPROVED: ['SCHEDULED'], PUBLISHED: ['UPDATE_REQUIRED', 'ARCHIVED'], UPDATE_REQUIRED: ['DRAFT', 'ARCHIVED'],
};

// POST /contents/{id}/transition. DRAFT -> FACT_CHECK is the SYSTEM step after a fresh citation check; the other
// moves are HUMAN on the editor's client. APPROVED and PUBLISHED have their own endpoints (approvals, publications).
export async function moveContent(user: SupabaseClient, svc: SupabaseClient, uid: string, id: string, to: string): Promise<{ ok: true; status: string } | Err> {
  const { data: c } = await user.from('contents').select('status').eq('id', id).maybeSingle();
  if (!c) return err(404, 'NOT_FOUND', 'content not found');
  if (to === 'APPROVED') return err(409, 'VALID_APPROVAL_NOT_FOUND', 'approve through POST /api/v1/admin/approvals');
  if (to === 'PUBLISHED') return err(409, 'TRANSITION_NOT_ALLOWED', 'publish through POST /api/v1/admin/publications');
  if (c.status === 'DRAFT' && to === 'FACT_CHECK') {
    const issues = await recheckCitations(svc, id);
    if (issues.length) return err(422, 'VALIDATION_FAILED', `${issues.length} citation/lint issues`, issues);
    const t = await transition(svc, svc, { entityType: 'content', entityId: id, toState: 'FACT_CHECK', actor: 'SYSTEM', note: `requested by ${uid}` });
    return t.ok ? { ok: true, status: 'FACT_CHECK' } : tErr(t);
  }
  if (!(HUMAN_TARGETS[c.status as string] ?? []).includes(to)) return err(409, 'TRANSITION_NOT_ALLOWED', `${c.status} -> ${to}`);
  const t = await transition(user, svc, { entityType: 'content', entityId: id, toState: to, actor: 'HUMAN', actorUserId: uid });
  return t.ok ? { ok: true, status: to } : tErr(t);
}

export async function gateReport(client: SupabaseClient, id: string) {
  const { data, error } = await client.rpc('publish_gate_report', { p_content_id: id });
  if (error) throw new Error(error.message);
  return data as { passed: boolean; pre_approval_passed: boolean; checks: { key: string; passed: boolean; reason: string | null; generation_id?: string; actual?: unknown; required?: unknown }[] };
}

// T9.4: ADMIN records APPROVE / REJECT with the current content hash, then the content moves (HUMAN).
// The approve button (and this endpoint) require every gate check except the approval itself (C-03).
export async function decideContent(user: SupabaseClient, svc: SupabaseClient, uid: string, id: string, decision: 'APPROVE' | 'REJECT', note: string | null): Promise<{ ok: true; status: string; entity_hash: string } | Err> {
  const { data: c } = await user.from('contents').select('status,version').eq('id', id).maybeSingle();
  if (!c) return err(404, 'NOT_FOUND', 'content not found');
  if (c.status !== 'REVIEW_REQUIRED') return err(409, 'TRANSITION_NOT_ALLOWED', `approval needs REVIEW_REQUIRED (now ${c.status})`);
  if (decision === 'REJECT' && !note?.trim()) return err(422, 'VALIDATION_FAILED', 'a reason is required to reject');
  if (decision === 'APPROVE') {
    const report = await gateReport(user, id);
    if (!report.pre_approval_passed) return err(409, 'PUBLISH_GATE_FAILED', 'the publish gate does not pass (apart from approval)', report);
  }
  const { data: hash, error: hErr } = await user.rpc('content_hash', { p_content_id: id });
  if (hErr) return err(500, 'DB_ERROR', hErr.message);
  const ins = await user.from('approvals').insert({ entity_type: 'content', entity_id: id, stage: 'REVIEW_REQUIRED', decision, actor_user_id: uid, entity_version: c.version, entity_hash: hash, note: note?.trim() || null });
  if (ins.error) return err(ins.error.code === '42501' ? 403 : 500, ins.error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', ins.error.code === '42501' ? 'approvals are recorded by ADMIN' : ins.error.message);
  const to = decision === 'APPROVE' ? 'APPROVED' : 'DRAFT';
  const t = await transition(user, svc, { entityType: 'content', entityId: id, toState: to, actor: 'HUMAN', actorUserId: uid, note: note ?? null });
  return t.ok ? { ok: true, status: to, entity_hash: hash as string } : tErr(t);
}

// T9.5: WEB publication. Idempotency-Key: the same key never publishes twice (the stored row is returned).
export async function publishContent(user: SupabaseClient, svc: SupabaseClient, uid: string, id: string, idempotencyKey: string): Promise<{ ok: true; status: 'PUBLISHED'; canonical_path: string; repeated: boolean } | Err> {
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) return err(422, 'VALIDATION_FAILED', 'Idempotency-Key header (8–128 safe characters) is required');
  const { data: prev } = await svc.from('publications').select('content_id,status,last_error').eq('idempotency_key', idempotencyKey).maybeSingle();
  const { data: c } = await user.from('contents').select('status,canonical_path').eq('id', id).maybeSingle();
  if (!c) return err(404, 'NOT_FOUND', 'content not found');
  if (prev) {
    if (prev.content_id !== id) return err(409, 'IDEMPOTENCY_KEY_REUSED', 'this key belongs to another content');
    return prev.status === 'PUBLISHED' ? { ok: true, status: 'PUBLISHED', canonical_path: c.canonical_path as string, repeated: true } : err(409, 'PUBLISH_GATE_FAILED', prev.last_error ?? 'previous attempt failed');
  }
  if (c.status !== 'APPROVED' && c.status !== 'SCHEDULED') return err(409, 'TRANSITION_NOT_ALLOWED', `publish needs APPROVED (now ${c.status})`);
  const pub = await user.from('publications').insert({ content_id: id, channel: 'WEB', status: 'SCHEDULED', scheduled_at: new Date().toISOString(), approved_by: uid, idempotency_key: idempotencyKey, attempt_count: 1 }).select('id').single();
  if (pub.error) {
    if (pub.error.code === '23505') return publishContent(user, svc, uid, id, idempotencyKey); // a concurrent call with the same key
    return err(pub.error.code === '42501' ? 403 : 500, pub.error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', pub.error.code === '42501' ? 'publishing is for ADMIN' : pub.error.message);
  }
  // The full gate is checked before SCHEDULED: the state table has no way back from SCHEDULED, so a content that
  // would fail at PUBLISHED stays APPROVED (the DB checks the gate again at the PUBLISHED transition).
  const report = await gateReport(user, id);
  if (!report.passed) {
    const failing = report.checks.filter((x) => !x.passed).map((x) => `${x.key}:${x.reason}`).join(', ');
    await svc.from('publications').update({ status: 'FAILED', last_error: `PUBLISH_GATE_FAILED: ${failing}`.slice(0, 2000) }).eq('id', pub.data.id);
    await svc.from('workflow_runs').insert({ job_type: 'TRANSITION', entity_type: 'content', entity_id: id, to_state: 'PUBLISHED', actor_type: 'SYSTEM', status: 'DENIED', ended_at: new Date().toISOString(), error: `PUBLISH_GATE_FAILED: ${failing}`.slice(0, 2000), metrics: { requested_by: uid } });
    return err(409, 'PUBLISH_GATE_FAILED', failing, report);
  }
  if (c.status === 'APPROVED') {
    const s = await transition(user, svc, { entityType: 'content', entityId: id, toState: 'SCHEDULED', actor: 'HUMAN', actorUserId: uid });
    if (!s.ok) { await svc.from('publications').update({ status: 'FAILED', last_error: `${s.code}: ${s.detail ?? ''}`.slice(0, 1000) }).eq('id', pub.data.id); return tErr(s); }
  }
  const p = await transition(svc, svc, { entityType: 'content', entityId: id, toState: 'PUBLISHED', actor: 'SYSTEM', note: `publication ${pub.data.id}` });
  if (!p.ok) {
    await svc.from('publications').update({ status: 'FAILED', last_error: `${p.code}: ${p.detail ?? ''}`.slice(0, 2000) }).eq('id', pub.data.id);
    return tErr(p);
  }
  await svc.from('publications').update({ status: 'PUBLISHED', published_at: new Date().toISOString(), channel_url: c.canonical_path }).eq('id', pub.data.id);
  return { ok: true, status: 'PUBLISHED', canonical_path: c.canonical_path as string, repeated: false };
}
