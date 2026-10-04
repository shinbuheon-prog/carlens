// POST /api/v1/admin/catalog/images/{id}/blur — { regions: [{x,y,w,h}] } (fractions) an editor drew over plates (00 D-91).
// Saved on the row; an existing copy is dropped and re-made with the blur, so the public page never shows the raw plate.
import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { mirrorPhoto, validRegions } from '@/lib/catalog/mirror';

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let body: { regions?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const regions = validRegions(body.regions);
  if (!regions) return apiError(422, 'VALIDATION_FAILED', 'regions: up to 8 rectangles {x,y,w,h} inside 0..1');
  // the editor's own client: RLS decides who may change photo rows
  const { data, error } = await g.client.from('vehicle_images').update({ blur_regions: regions, storage_path: null }).eq('id', id).select('id,human_checked');
  if (error) return apiError(500, 'DB_ERROR', error.message);
  if (!data?.length) return apiError(404, 'NOT_FOUND', 'photo not found');
  revalidatePath('/discover');
  if (data[0]!.human_checked) after(async () => { const m = await mirrorPhoto(serviceClient(), id); if (m.ok) revalidatePath('/discover'); else console.warn(`blur mirror ${id}: ${m.reason}`); });
  return NextResponse.json({ id, regions });
}
