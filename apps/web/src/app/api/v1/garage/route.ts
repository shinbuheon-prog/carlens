// /api/v1/garage — anonymous Dream Garage (00 D-85). GET list · POST {generation, surface} · DELETE ?generation=
// The session cookie (cl_sid) identifies the browser; only its HMAC is stored. Bots get an empty garage.
import { NextResponse, type NextRequest } from 'next/server';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { isBot, SESSION_COOKIE, SESSION_MAX_AGE, sessionFrom } from '@/lib/events/collect';
import { addToGarage, listGarage, removeFromGarage, visitorKey } from '@/lib/garage/service';
import { anonClient } from '@/lib/public/data';
import { cardsBySlug, type BrowseTrim } from '@/lib/public/browse';
import { specSummary } from '@/lib/public/spec-summary';

function ctx(req: NextRequest) {
  const session = sessionFrom(req.cookies.get(SESSION_COOKIE)?.value);
  const done = (res: NextResponse) => {
    if (session.isNew) res.cookies.set(SESSION_COOKIE, session.id, { maxAge: SESSION_MAX_AGE, httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/' });
    res.headers.set('cache-control', 'no-store');
    return res;
  };
  return { key: visitorKey(session.id), done };
}

export async function GET(req: NextRequest) {
  const { key, done } = ctx(req);
  if (isBot(req.headers.get('user-agent'))) return done(NextResponse.json({ generations: [] }));
  try {
    const slugs = await listGarage(serviceClient(), key);
    if (req.nextUrl.searchParams.get('detail') !== '1') return done(NextResponse.json({ generations: slugs }));
    // cards and published compare pages come from the public views (anon), same data as /discover
    const db = anonClient();
    const [cards, { data: compares }, { data: hubs }] = await Promise.all([
      cardsBySlug(db, slugs),
      db.from('v_published_contents').select('canonical_path,generation_slugs').eq('page_type', 'COMPARE'),
      // official KR facts for the side-by-side table (same view as the hub's spec block)
      slugs.length ? db.from('v_browse_hub').select('generation_slug,kr_trims').in('generation_slug', slugs) : Promise.resolve({ data: [] }),
    ]);
    const order = new Map(slugs.map((s, i) => [s, i]));
    return done(NextResponse.json({
      generations: slugs,
      cards: cards.sort((a, b) => order.get(a.generation_slug)! - order.get(b.generation_slug)!),
      facts: Object.fromEntries(((hubs ?? []) as { generation_slug: string; kr_trims: BrowseTrim[] }[]).map((h) => [h.generation_slug, specSummary(h.kr_trims ?? [])])),
      compare_paths: ((compares ?? []) as { canonical_path: string; generation_slugs: string[] }[]).filter((c) => c.generation_slugs.every((g) => slugs.includes(g))).map((c) => ({ path: c.canonical_path, generations: c.generation_slugs })),
    }));
  } catch (e) { return apiError(500, 'DB_ERROR', (e as Error).message); }
}

export async function POST(req: NextRequest) {
  const { key, done } = ctx(req);
  if (isBot(req.headers.get('user-agent'))) return done(new NextResponse(null, { status: 204 }));
  let body: { generation?: string; surface?: string };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!body.generation || !/^[a-z0-9-]{1,64}$/.test(body.generation)) return apiError(422, 'VALIDATION_FAILED', 'generation slug required');
  const r = await addToGarage(serviceClient(), key, body.generation, body.surface ?? null);
  if (!r.ok) return done(apiError(r.status, r.code, r.message) as NextResponse);
  return done(NextResponse.json({ generations: r.slugs }, { status: 201 }));
}

export async function DELETE(req: NextRequest) {
  const { key, done } = ctx(req);
  const slug = req.nextUrl.searchParams.get('generation') ?? '';
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) return apiError(422, 'VALIDATION_FAILED', 'generation slug required');
  const r = await removeFromGarage(serviceClient(), key, slug);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return done(NextResponse.json({ generations: r.slugs }));
}
