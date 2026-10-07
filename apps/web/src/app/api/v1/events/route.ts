// POST /api/v1/events — behaviour events (03 §2, 00 §8). Anonymous session cookie, bot filter, rate limit (429),
// insert by the server with the service role (02 §7: no direct anon INSERT).
// LOVABLE_EVENT_EXCEPTION (D-121): the one allowed cross-origin sender sends a body session_id, gets CORS headers, no cookie.
import { NextResponse, type NextRequest } from 'next/server';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { allowedOrigin, CROSS_ORIGIN_CHANNEL_REF, bodySession, clientIp, CORS_HEADERS, ipHash, isBot, LIMITS, parseEvent, SESSION_COOKIE, SESSION_MAX_AGE, sessionFrom, sessionHash } from '@/lib/events/collect';

export function OPTIONS(req: NextRequest) {
  const origin = allowedOrigin(req.headers.get('origin'));
  if (!origin) return new NextResponse(null, { status: 204 });
  return new NextResponse(null, { status: 204, headers: { ...CORS_HEADERS(origin), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
}

export async function POST(req: NextRequest) {
  const origin = allowedOrigin(req.headers.get('origin'));
  const cors = (res: NextResponse) => {
    if (origin) for (const [k, v] of Object.entries(CORS_HEADERS(origin))) res.headers.set(k, v);
    return res;
  };
  const session = origin ? { id: '', isNew: false } : sessionFrom(req.cookies.get(SESSION_COOKIE)?.value);
  const done = (res: NextResponse) => {
    if (session.isNew) res.cookies.set(SESSION_COOKIE, session.id, { maxAge: SESSION_MAX_AGE, httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/' });
    return cors(res);
  };
  if (isBot(req.headers.get('user-agent'))) return done(new NextResponse(null, { status: 204 }));
  let body: unknown;
  try { body = await req.json(); } catch { return done(apiError(422, 'VALIDATION_FAILED', 'JSON body required') as NextResponse); }
  if (origin) {
    const id = bodySession(body);
    if (!id) return done(apiError(422, 'VALIDATION_FAILED', 'session_id must be a UUID') as NextResponse);
    session.id = id;
  }
  const ev = parseEvent(body);
  if (typeof ev === 'string') return done(apiError(422, 'VALIDATION_FAILED', ev) as NextResponse);
  if (origin) ev.channel_ref = CROSS_ORIGIN_CHANNEL_REF;
  const svc = serviceClient();
  const { data: verdict, error } = await svc.rpc('event_rate_check', { p_ip_hash: ipHash(clientIp(req.headers)), p_session_hash: sessionHash(session.id), p_ip_per_minute: LIMITS.ip, p_session_per_hour: LIMITS.session });
  if (error) return done(apiError(500, 'DB_ERROR', error.message) as NextResponse);
  if (verdict !== 'OK') return done(apiError(429, 'RATE_LIMITED', verdict === 'IP' ? `over ${LIMITS.ip} events per minute` : `over ${LIMITS.session} events per hour`) as NextResponse);
  const { error: insErr } = await svc.from('analytics_events').insert({ session_id: session.id, ...ev });
  if (insErr) return done(apiError(422, 'VALIDATION_FAILED', insErr.code === '23503' ? 'unknown content_id' : insErr.message) as NextResponse);
  return done(new NextResponse(null, { status: 204 }));
}
