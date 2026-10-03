// PATCH /api/v1/admin/claims/{id} — editor edits a claim (EXTRACTED only; APPROVED is immutable, D-23).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { editClaim } from '@/lib/claims/service';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let patch: Record<string, unknown>;
  try { patch = (await req.json()) as Record<string, unknown>; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await editClaim(g.client, serviceClient(), g.editor.id, id, patch);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json({ id, ok: true });
}
