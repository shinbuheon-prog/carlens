// POST /api/v1/events — behaviour events (03 §2, 00 §8). Anonymous session cookie, bot filter, rate limit (429),
// insert by the server with the service role (02 §7: no direct anon INSERT).
import { NextResponse, type NextRequest } from 'next/server';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { clientIp, ipHash, isBot, LIMITS, parseEvent, SESSION_COOKIE, SESSION_MAX_AGE, sessionFrom, sessionHash } from '@/lib/events/collect';

export async function POST(req: NextRequest) {
  const session = sessionFrom(req.cookies.get(SESSION_COOKIE)?.value);
  const done = (res: NextResponse) => {
    if (session.isNew) res.cookies.set(SESSION_COOKIE, session.id, { maxAge: SESSION_MAX_AGE, httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/' });
    return res;
  };
  if (isBot(req.headers.get('user-agent'))) return done(new NextResponse(null, { status: 204 }));
  let body: unknown;
  try { body = await req.json(); } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const ev = parseEvent(body);
  if (typeof ev === 'string') return apiError(422, 'VALIDATION_FAILED', ev);
  const svc = serviceClient();
  const { data: verdict, error } = await svc.rpc('event_rate_check', { p_ip_hash: ipHash(clientIp(req.headers)), p_session_hash: sessionHash(session.id), p_ip_per_minute: LIMITS.ip, p_session_per_hour: LIMITS.session });
  if (error) return apiError(500, 'DB_ERROR', error.message);
  if (verdict !== 'OK') return done(apiError(429, 'RATE_LIMITED', verdict === 'IP' ? `over ${LIMITS.ip} events per minute` : `over ${LIMITS.session} events per hour`) as NextResponse);
  const { error: insErr } = await svc.from('analytics_events').insert({ session_id: session.id, ...ev });
  if (insErr) return apiError(422, 'VALIDATION_FAILED', insErr.code === '23503' ? 'unknown content_id' : insErr.message);
  return done(new NextResponse(null, { status: 204 }));
}
