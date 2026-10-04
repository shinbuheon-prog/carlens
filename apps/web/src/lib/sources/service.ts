// Source Inbox services (Session 3). Clients are passed in so the actor is explicit (D-22, D-32):
//   registerSource / confirmRights  -> the signed-in editor's client (HUMAN)
//   ingestSource                    -> the service client (SYSTEM); the requesting editor is only recorded in metrics
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { urlHash, normalizeUrl } from '@carlens/schemas/url';
import { canonicalYouTube, parseTimestampNotes } from '@carlens/schemas/video';
import { youtubeOEmbed, type Fetcher } from './oembed';
import { URL_HASH, INGEST, type FetchErrorCode } from '../../../../../config/ingest';
import { fetchArticle } from '../ingest/fetch-article';
import { transition } from '../db/transition';

const TRACKING = { prefixes: URL_HASH.TRACKING_PARAM_PREFIXES, names: URL_HASH.TRACKING_PARAMS };
export const SOURCE_TYPES = ['ARTICLE', 'VIDEO', 'OFFICIAL', 'NEWS', 'RECALL'] as const;
export const INGESTION_METHODS = ['ARTICLE', 'MANUAL_NOTE', 'MANUAL_TEXT'] as const;
export const RIGHTS = ['UNKNOWN', 'LINK_ONLY', 'LICENSED', 'OWN', 'RESTRICTED'] as const;

export type ServiceError = { ok: false; status: number; code: string; message: string; details?: unknown };
type Ok<T> = { ok: true } & T;

export type RegisterInput = {
  url: string; source_type: string; ingestion_method: string; publisher?: string | null; country_code?: string | null;
  language?: string | null; title?: string | null; published_at?: string | null; rights_status?: string | null; generation_slug?: string | null;
};

function invalid(message: string, details?: unknown): ServiceError {
  return { ok: false, status: 422, code: 'VALIDATION_FAILED', message, details };
}

export function validateRegister(i: RegisterInput): ServiceError | null {
  try { normalizeUrl(i.url, TRACKING); } catch (e) { return invalid(`url: ${(e as Error).message}`); }
  if (!SOURCE_TYPES.includes(i.source_type as never)) return invalid(`source_type must be one of ${SOURCE_TYPES.join(', ')}`);
  if (!INGESTION_METHODS.includes(i.ingestion_method as never)) return invalid(`ingestion_method must be one of ${INGESTION_METHODS.join(', ')}`);
  if (i.rights_status && !RIGHTS.includes(i.rights_status as never)) return invalid(`rights_status must be one of ${RIGHTS.join(', ')}`);
  if (i.country_code && !/^[A-Z]{2}$/.test(i.country_code)) return invalid('country_code must be two upper-case letters');
  // 05 §1: no YouTube download or transcript scraping -> videos are MANUAL_NOTE only
  if (i.source_type === 'VIDEO' && i.ingestion_method !== 'MANUAL_NOTE') return invalid('VIDEO sources use ingestion_method MANUAL_NOTE (viewing notes)');
  if (i.source_type === 'VIDEO' && !canonicalYouTube(i.url)) return invalid('VIDEO sources are YouTube links (watch, youtu.be, shorts)');
  return null;
}

export async function registerSource(user: SupabaseClient, i: RegisterInput, fetcher?: Fetcher): Promise<Ok<{ id: string; url_hash: string; oembed: 'USED' | 'FAILED' | 'SKIPPED' }> | ServiceError> {
  const bad = validateRegister(i);
  if (bad) return bad;
  // S14: one canonical form per video (watch?v=ID) so youtu.be / shorts / tracking variants are duplicates
  const video = i.source_type === 'VIDEO' ? canonicalYouTube(i.url) : null;
  const canonical = video ?? normalizeUrl(i.url, TRACKING);
  const hash = urlHash(canonical, TRACKING);
  // title and channel from YouTube oEmbed when the editor left them empty; on failure the editor types them
  let oembed: 'USED' | 'FAILED' | 'SKIPPED' = 'SKIPPED';
  if (video && (!i.title || !i.publisher)) {
    const o = await youtubeOEmbed(video, fetcher);
    oembed = o ? 'USED' : 'FAILED';
    if (o) i = { ...i, title: i.title || o.title, publisher: i.publisher || o.channel };
    else if (!i.title || !i.publisher) return invalid('영상 제목·채널을 YouTube에서 읽지 못했습니다. 제목과 매체(채널)를 직접 입력해 다시 등록하세요', { oembed: 'FAILED', missing: [!i.title && 'title', !i.publisher && 'publisher'].filter(Boolean) });
  }
  const { data, error } = await user.from('sources').insert({
    source_type: i.source_type,
    canonical_url: canonical,
    url_hash: hash,
    publisher: i.publisher || null,
    country_code: i.country_code || null,
    language: i.language || null,
    title: i.title || null,
    published_at: i.published_at || null,
    rights_status: i.rights_status || 'UNKNOWN',
    ingestion_method: i.ingestion_method,
    metadata: i.generation_slug ? { generation_slug: i.generation_slug } : null,
  }).select('id').single();
  if (error) {
    if (error.code === '23505') {
      const { data: existing } = await user.from('sources').select('id').eq('url_hash', hash).maybeSingle();
      return { ok: false, status: 409, code: 'DUPLICATE_URL', message: 'this URL is already registered', details: { id: existing?.id ?? null, url_hash: hash } };
    }
    if (error.code === '42501') return { ok: false, status: 403, code: 'FORBIDDEN', message: 'editor role required' };
    return { ok: false, status: 500, code: 'DB_ERROR', message: error.message };
  }
  return { ok: true, id: data.id as string, url_hash: hash, oembed };
}

// D-31: a person confirms rights, then the source moves NEW -> RIGHTS_CHECK as HUMAN.
export async function confirmRights(user: SupabaseClient, log: SupabaseClient, uid: string, id: string, rights: string): Promise<Ok<{ status: string }> | ServiceError> {
  if (!RIGHTS.includes(rights as never) || rights === 'UNKNOWN') return invalid('choose LINK_ONLY, LICENSED, OWN or RESTRICTED');
  const { error } = await user.from('sources').update({ rights_status: rights }).eq('id', id);
  if (error) return { ok: false, status: error.code === '42501' ? 403 : 500, code: error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', message: error.message };
  const { data: s } = await user.from('sources').select('status').eq('id', id).maybeSingle();
  if (!s) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'source not found' };
  if (s.status !== 'NEW') return { ok: true, status: s.status as string };
  const t = await transition(user, log, { entityType: 'source', entityId: id, toState: 'RIGHTS_CHECK', actor: 'HUMAN', actorUserId: uid, note: `rights ${rights}` });
  if (!t.ok) return { ok: false, status: t.code === 'FORBIDDEN' ? 403 : 409, code: t.code, message: t.detail ?? t.code };
  return { ok: true, status: 'RIGHTS_CHECK' };
}

export type IngestOutcome =
  | Ok<{ status: 'INGESTED'; review_id: string; snapshot_id: string; paragraphs: number }>
  | { ok: true; status: 'FETCH_FAILED'; fallback: 'MANUAL_TEXT'; fetch_error: FetchErrorCode; detail: string; rights_hint: 'LINK_ONLY 권장' | null };

function splitManual(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Ingest once. ARTICLE: robots + one fetch; on failure records fetch_error and offers MANUAL_TEXT (CLAUDE.md rule 12).
// MANUAL_NOTE / MANUAL_TEXT (or a failed ARTICLE with pasted text): stores the given text.
export async function ingestSource(svc: SupabaseClient, sourceId: string, requestedBy: string, manualText?: string | null): Promise<IngestOutcome | ServiceError> {
  const started = Date.now();
  const { data: src, error } = await svc.from('sources').select('id,status,ingestion_method,rights_status,canonical_url,country_code,title,metadata,fetch_error').eq('id', sourceId).maybeSingle();
  if (error) return { ok: false, status: 500, code: 'DB_ERROR', message: error.message };
  if (!src) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'source not found' };
  if (src.status !== 'RIGHTS_CHECK') return { ok: false, status: 409, code: 'TRANSITION_NOT_ALLOWED', message: `ingest needs status RIGHTS_CHECK (now ${src.status}); confirm rights first` };
  if (src.rights_status === 'RESTRICTED' || src.rights_status === 'UNKNOWN') return { ok: false, status: 409, code: 'RIGHTS_REQUIRED', message: `rights_status ${src.rights_status}: no ingest` };

  const run = (status: string, extra: Record<string, unknown>) => svc.from('workflow_runs').insert({
    job_type: 'INGEST', entity_type: 'source', entity_id: sourceId, actor_type: 'SYSTEM', status,
    latency_ms: Date.now() - started, ended_at: new Date().toISOString(), metrics: { requested_by: requestedBy, ...extra },
    error: (extra.error as string | undefined) ?? null,
  });

  let paragraphs: string[];
  let times: (number | null)[] | null = null; // S14: second of the video each note line refers to
  let method: string = src.ingestion_method as string;
  let title: string | null = (src.title as string | null) ?? null;
  const isVideo = !!canonicalYouTube(src.canonical_url as string) && method === 'MANUAL_NOTE';
  if (isVideo && manualText != null && manualText.trim()) {
    const notes = parseTimestampNotes(manualText);
    if (notes.errors.length) return invalid('시청 노트의 시간 형식을 고쳐 주세요', { lines: notes.errors });
    paragraphs = notes.lines.map((l) => l.text);
    times = notes.lines.map((l) => l.t);
  } else if (manualText != null && manualText.trim()) {
    paragraphs = splitManual(manualText);
    if (method === 'ARTICLE') method = 'MANUAL_TEXT'; // the fallback path the editor chose
  } else if (method === 'ARTICLE') {
    const f = await fetchArticle(src.canonical_url as string);
    if (!f.ok) {
      await svc.from('sources').update({ fetch_error: `${f.code}: ${f.detail}`.slice(0, 500) }).eq('id', sourceId);
      await run('FAILED', { fetch_error: f.code, error: `${f.code}: ${f.detail}` });
      return { ok: true, status: 'FETCH_FAILED', fallback: 'MANUAL_TEXT', fetch_error: f.code, detail: f.detail, rights_hint: f.code === 'ROBOTS_DISALLOWED' ? 'LINK_ONLY 권장' : null };
    }
    paragraphs = f.extracted.paragraphs;
    title = title ?? f.extracted.title;
  } else {
    return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: `${method} needs text (viewing notes or pasted article text)` };
  }
  if (!paragraphs.length) return { ok: false, status: 422, code: 'VALIDATION_FAILED', message: 'text is empty' };

  const doc = { source_id: sourceId, parser_version: INGEST.PARSER_VERSION, method, paragraphs: paragraphs.map((text, i) => (times ? { n: i + 1, text, t: times[i] ?? null } : { n: i + 1, text })) };
  const body = JSON.stringify(doc);
  const contentHash = createHash('sha256').update(body).digest('hex');
  const path = `${sourceId}/${contentHash}.json`;
  const up = await svc.storage.from(INGEST.RAW_BUCKET).upload(path, new Blob([body], { type: 'application/json' }), { upsert: true, contentType: 'application/json' });
  if (up.error) return { ok: false, status: 500, code: 'STORAGE_ERROR', message: up.error.message };

  const { data: snap, error: snapErr } = await svc.from('source_snapshots').insert({
    source_id: sourceId, content_hash: contentHash, storage_ref: `${INGEST.RAW_BUCKET}/${path}`, parser_version: INGEST.PARSER_VERSION,
    retention_until: new Date(Date.now() + INGEST.RETENTION_DAYS * 86_400_000).toISOString(), metadata: { method, paragraphs: paragraphs.length },
  }).select('id').single();
  if (snapErr) return { ok: false, status: 500, code: 'DB_ERROR', message: snapErr.message };

  const upd = await svc.from('sources').update({ raw_ref: `${INGEST.RAW_BUCKET}/${path}`, raw_content_hash: contentHash, fetch_error: null, title, ingestion_method: method }).eq('id', sourceId);
  if (upd.error) return { ok: false, status: 500, code: 'DB_ERROR', message: upd.error.message };

  // review row: generation may stay unknown until extraction (ticket 03); KR sources get market KR for self-mapping later (D-15)
  const genSlug = (src.metadata as { generation_slug?: string } | null)?.generation_slug ?? null;
  let generationId: string | null = null;
  if (genSlug) {
    const { data: g } = await svc.from('generations').select('id').eq('slug', genSlug).maybeSingle();
    generationId = (g?.id as string | undefined) ?? null;
  }
  const { data: review, error: revErr } = await svc.from('reviews').insert({
    source_id: sourceId, generation_id: generationId, market_code: src.country_code === 'KR' ? 'KR' : null,
  }).select('id').single();
  if (revErr) return { ok: false, status: 500, code: 'DB_ERROR', message: revErr.message };

  const t = await transition(svc, svc, { entityType: 'source', entityId: sourceId, toState: 'INGESTED', actor: 'SYSTEM', note: `ingest ${method}` });
  if (!t.ok) return { ok: false, status: 409, code: t.code, message: t.detail ?? t.code };
  await run('SUCCEEDED', { method, paragraphs: paragraphs.length, snapshot_id: snap.id, review_id: review.id });
  return { ok: true, status: 'INGESTED', review_id: review.id as string, snapshot_id: snap.id as string, paragraphs: paragraphs.length };
}
