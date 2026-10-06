// POST /api/v1/admin/videos/{id} — { listed } by ADMIN (00 F10 · V2). Listing also records who checked the video.
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { setVideoListed } from '@/lib/videos/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'videos are listed by ADMIN');
  const { id } = await ctx.params;
  let body: { listed?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (typeof body.listed !== 'boolean') return apiError(422, 'VALIDATION_FAILED', 'listed is required');
  const r = await setVideoListed(g.client, g.editor.id, id, body.listed);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  revalidatePath('/cars/[brand]/[model]', 'page');
  return NextResponse.json({ id, listed: body.listed });
}
