// PATCH /api/v1/admin/trims/{id} — edit a trim, or { verify: true } to stamp verified_at / verified_by (05 §2).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { markVerified, updateTrim } from '@/lib/vehicles/service';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let b: { verify?: boolean; name?: string; fuel?: string | null; drivetrain?: string | null; active?: boolean };
  try { b = (await req.json()) as typeof b; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = b.verify ? await markVerified(g.client, g.editor.id, id) : await updateTrim(g.client, id, b);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json({ id, ok: true });
}
