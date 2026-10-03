// POST /api/v1/admin/contents/{id}/transition — { to }. DRAFT -> FACT_CHECK re-checks citations (SYSTEM); the review
// moves are HUMAN. APPROVED goes through /approvals and PUBLISHED through /publications.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { moveContent } from '@/lib/content/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let body: { to?: string };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await moveContent(g.client, serviceClient(), g.editor.id, id, String(body.to ?? ''));
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json({ id, status: r.status });
}
