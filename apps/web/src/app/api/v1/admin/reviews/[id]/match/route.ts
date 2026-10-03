// POST /api/v1/admin/reviews/{id}/match — run the code Matcher (SERVICE_AGENT): MATCHED or NEEDS_HUMAN (T5.3).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { runMatcher } from '@/lib/agents/matcher';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  const r = await runMatcher(serviceClient(), id);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json(r);
}
