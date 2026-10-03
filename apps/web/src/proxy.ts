// Next 16 proxy (formerly middleware): refreshes the Supabase session cookie and guards /admin and /api/v1/admin.
// Signed out -> /login (pages) or 401 (API). Signed in without app_role ADMIN/EDITOR -> 403 (T3.4).
// The role comes from the DB (current_app_role()), never from a client-supplied value.
// Public pages (no session work): /compare/{b}-vs-{a} -> 301 to dictionary order (release test 11);
// "<public page>?preview=<token>" -> rewrite to /preview/<path> with X-Robots-Tag noindex (00 PREVIEW, test 10).
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { sameOrigin } from './lib/http';

const SESSION_COOKIE = 'cl_sid'; // same name as lib/events/collect.ts
const SESSION_MAX_AGE_S = 365 * 24 * 60 * 60; // SESSION_ID: 1 year (config/analytics.ts)

const FORBIDDEN_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>권한 없음 · carlens</title></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:2rem auto;padding:0 1rem"><h1>403 · 권한이 없습니다</h1>
<p>관리자 화면은 편집자(EDITOR)나 관리자(ADMIN) 역할이 있는 계정만 쓸 수 있습니다. 역할은 운영자가 부여합니다.</p>
<p><a href="/auth/signout">로그아웃</a></p></body></html>`;

function publicPages(request: NextRequest): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  const pair = pathname.match(/^\/compare\/(.+?)-vs-(.+)$/);
  if (pair && pair[1]! > pair[2]!) {
    const to = sameOrigin(request, `/compare/${pair[2]}-vs-${pair[1]}`);
    to.search = request.nextUrl.search;
    return NextResponse.redirect(to, 301);
  }
  if (pathname.startsWith('/preview/')) {
    const res = NextResponse.next();
    res.headers.set('x-robots-tag', 'noindex, nofollow');
    return res;
  }
  if ((pathname.startsWith('/compare/') || pathname.startsWith('/cars/')) && searchParams.has('preview')) {
    const to = sameOrigin(request, `/preview${pathname}`);
    to.search = request.nextUrl.search;
    const res = NextResponse.rewrite(to);
    res.headers.set('x-robots-tag', 'noindex, nofollow');
    return res;
  }
  if (pathname.startsWith('/compare/') || pathname.startsWith('/cars/') || pathname === '/discover' || pathname === '/garage') {
    // SESSION_ID (00 §8): the anonymous session cookie is issued with the page, so the page's first events
    // (VIEW and anything right after it) share one session instead of racing to create two
    const res = NextResponse.next();
    if (!request.cookies.get(SESSION_COOKIE)) {
      res.cookies.set(SESSION_COOKIE, crypto.randomUUID(), { maxAge: SESSION_MAX_AGE_S, httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:', path: '/' });
    }
    return res;
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const pub = publicPages(request);
  if (pub) return pub;
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return new NextResponse('Supabase is not configured', { status: 500 });

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith('/api/');
  const guarded = path.startsWith('/admin') || path.startsWith('/api/v1/admin');
  if (!guarded) return response;

  if (!user) {
    if (isApi) return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'sign in first' } }, { status: 401 });
    const login = sameOrigin(request, '/login');
    login.searchParams.set('next', path);
    return NextResponse.redirect(login);
  }
  const { data: role } = await supabase.rpc('current_app_role');
  if (role !== 'ADMIN' && role !== 'EDITOR') {
    if (isApi) return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'editor role required' } }, { status: 403 });
    // a direct 403 (a rewrite to a page would render with status 200)
    return new NextResponse(FORBIDDEN_HTML, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
  }
  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/api/v1/admin/:path*', '/compare/:path*', '/cars/:path*', '/preview/:path*', '/discover', '/garage'],
};
