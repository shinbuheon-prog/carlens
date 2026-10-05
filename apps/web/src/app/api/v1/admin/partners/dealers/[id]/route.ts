// POST /api/v1/admin/partners/dealers/{id} — { listed } by ADMIN (00 D-104).
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { setDealerListed } from '@/lib/partners/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'partners are for ADMIN');
  const { id } = await ctx.params;
  let body: { listed?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (typeof body.listed !== 'boolean') return apiError(422, 'VALIDATION_FAILED', 'listed is required');
  const r = await setDealerListed(g.client, g.editor.id, id, body.listed);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  revalidatePath('/partners/dealers');
  return NextResponse.json({ id, listed: body.listed });
}
