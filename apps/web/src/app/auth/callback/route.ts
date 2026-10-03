// Magic-link landing: exchange the PKCE code for a session cookie, then go to `next` (same-site paths only).
import { NextResponse, type NextRequest } from 'next/server';
import { userClient } from '@/lib/db/user';
import { sameOrigin } from '@/lib/http';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const raw = request.nextUrl.searchParams.get('next') ?? '/admin';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/admin';
  if (code) {
    const supabase = await userClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(sameOrigin(request, next));
  }
  return NextResponse.redirect(sameOrigin(request, `/login?error=link&next=${encodeURIComponent(next)}`));
}
