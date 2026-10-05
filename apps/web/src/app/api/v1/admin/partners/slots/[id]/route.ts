// POST /api/v1/admin/partners/slots/{id} — { listed?, page_scope?, brand_slug? } by ADMIN (00 D-98, D-104).
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { setSlot } from '@/lib/partners/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'partners are for ADMIN');
  const { id } = await ctx.params;
  let body: { listed?: unknown; page_scope?: unknown; brand_slug?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await setSlot(g.client, g.editor.id, id, {
    ...(typeof body.listed === 'boolean' ? { listed: body.listed } : {}),
    ...(typeof body.page_scope === 'string' ? { page_scope: body.page_scope } : {}),
    ...(body.brand_slug === null || typeof body.brand_slug === 'string' ? { brand_slug: body.brand_slug as string | null } : {}),
  });
  if (!r.ok) return apiError(r.status, r.code, r.message);
  revalidatePath('/partners'); revalidatePath('/partners/dealers'); revalidatePath('/cars/[brand]', 'page'); revalidatePath('/cars/[brand]/[model]', 'page');
  return NextResponse.json({ id, ok: true });
}
