// POST /api/v1/admin/catalog/images/mirror — copy checked photos still served from Commons into our bucket (00 D-91).
// An editor runs it from /admin/catalog; at most 4 per call (plate detection runs first), one at a time (Commons rate limits bursts).
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { serviceClient } from '@/lib/db/server';
import { mirrorPending } from '@/lib/catalog/mirror';
import { anthropicCall } from '@/lib/agents/llm';

export const maxDuration = 60;

export async function POST() {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const results = await mirrorPending(serviceClient(), 4, fetch, 800, anthropicCall); // plate detection first: fewer per call
  if (results.some((r) => r.result.ok)) revalidatePath('/discover');
  return NextResponse.json({
    copied: results.filter((r) => r.result.ok).length,
    failed: results.filter((r) => !r.result.ok).map((r) => ({ id: r.id, reason: (r.result as { reason: string }).reason })),
  });
}
