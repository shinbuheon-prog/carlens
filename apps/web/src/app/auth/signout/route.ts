import { NextResponse, type NextRequest } from 'next/server';
import { userClient } from '@/lib/db/user';
import { sameOrigin } from '@/lib/http';

export async function GET(request: NextRequest) {
  const supabase = await userClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(sameOrigin(request, '/login'));
}
