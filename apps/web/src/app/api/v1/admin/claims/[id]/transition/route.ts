// POST /api/v1/admin/claims/{id}/transition — APPROVED / REJECTED by the signed-in editor (HUMAN, CLAUDE.md rule 1).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { decideClaim } from '@/lib/claims/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let body: { to?: string; reason?: string | null };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await decideClaim(g.client, serviceClient(), g.editor.id, id, String(body.to ?? ''), body.reason ?? null);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json({ id, status: r.status });
}
