// Event collection rules (00 §8, D-18): anonymous session UUID cookie (1 year), no PII, bot UA filter,
// IP 60/min and session 300/h via event_rate_check (hashes only), inserted by the server with the service role.
import { createHmac, randomUUID } from 'node:crypto';
import { ANALYTICS } from '../../../../../config/analytics';

export const SESSION_COOKIE = 'cl_sid';
// 00 §8 EVENTS (D-89: V1 5 + Phase 2 Discovery 8), one list for the DB enum, config and this collector
export const EVENT_NAMES = ANALYTICS.EVENTS;
const DIMENSIONS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE', 'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// BOT_FILTER: user-agent based (00 §8). Headless browsers used by people's tools are not bots by default.
const BOT_UA = /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|whatsapp|curl|wget|python-requests|httpclient|go-http-client/i;

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT_UA.test(userAgent);
}

export type EventInput = { event_name: string; content_id: string | null; dimension: string | null; payload: Record<string, unknown> | null; channel_ref: string | null };

export function parseEvent(body: unknown): EventInput | string {
  if (!body || typeof body !== 'object') return 'JSON object required';
  const b = body as Record<string, unknown>;
  if (!EVENT_NAMES.includes(b.event_name as never)) return `event_name must be one of ${EVENT_NAMES.join(', ')}`;
  if (b.content_id != null && (typeof b.content_id !== 'string' || !UUID.test(b.content_id))) return 'content_id must be a UUID';
  if (b.dimension != null && !DIMENSIONS.includes(b.dimension as string)) return 'dimension must be a claim_dimension';
  if (b.payload != null && (typeof b.payload !== 'object' || Array.isArray(b.payload))) return 'payload must be an object';
  if (b.payload != null && JSON.stringify(b.payload).length > 2048) return 'payload is too large (2 KB)';
  if (b.channel_ref != null && (typeof b.channel_ref !== 'string' || b.channel_ref.length > 64)) return 'channel_ref must be a short string';
  return { event_name: b.event_name as string, content_id: (b.content_id as string) ?? null, dimension: (b.dimension as string) ?? null, payload: (b.payload as Record<string, unknown>) ?? null, channel_ref: (b.channel_ref as string) ?? null };
}

// LOVABLE_EVENT_EXCEPTION (D-121): exactly one cross-origin sender; everything else behaves as before.
export const CROSS_ORIGIN_CHANNEL_REF = ANALYTICS.CROSS_ORIGIN_CHANNEL_REF;
export function allowedOrigin(origin: string | null): string | null {
  return origin === ANALYTICS.CROSS_ORIGIN_EVENT_ORIGIN ? origin : null;
}
export const CORS_HEADERS = (origin: string) => ({ 'access-control-allow-origin': origin, vary: 'Origin' });
// Cross-origin requests cannot use the cookie: the browser-made random UUID comes in the body.
export function bodySession(body: unknown): string | null {
  const id = body && typeof body === 'object' ? (body as Record<string, unknown>).session_id : undefined;
  return typeof id === 'string' && UUID.test(id) ? id : null;
}

export function sessionFrom(cookie: string | undefined): { id: string; isNew: boolean } {
  return cookie && UUID.test(cookie) ? { id: cookie, isNew: false } : { id: randomUUID(), isNew: true };
}

// RATE_LIMIT_STORE (D-18): (daily salt + IP) hashed; the salt is derived from a server secret, never stored.
function key(): string {
  const s = process.env.PREVIEW_TOKEN_SECRET;
  if (!s) throw new Error('PREVIEW_TOKEN_SECRET must be set on the server (also keys the event IP hash)');
  return s;
}
export function ipHash(ip: string, day = new Date().toISOString().slice(0, 10)): string {
  return createHmac('sha256', key()).update(`event-ip:${day}:${ip}`).digest('hex');
}
export function sessionHash(sessionId: string): string {
  return createHmac('sha256', key()).update(`event-session:${sessionId}`).digest('hex');
}
export function clientIp(h: Headers): string {
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}
export const LIMITS = { ip: ANALYTICS.RATE_LIMIT_PER_IP_PER_MINUTE, session: ANALYTICS.RATE_LIMIT_PER_SESSION_PER_HOUR };
export const SESSION_MAX_AGE = ANALYTICS.SESSION_COOKIE_MAX_AGE_DAYS * 24 * 60 * 60;
