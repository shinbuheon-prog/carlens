// POST /api/v1/admin/catalog/listing — { generation, listed } by ADMIN (00 D-88): what the browse surfaces show.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { setListing } from '@/lib/catalog/service';
import { revalidatePath } from 'next/cache';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'listing is for ADMIN');
  let body: { generation?: string; listed?: boolean };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!body.generation || typeof body.listed !== 'boolean') return apiError(422, 'VALIDATION_FAILED', 'generation and listed are required');
  const r = await setListing(g.client, g.editor.id, body.generation, body.listed);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  revalidatePath('/discover');
  revalidatePath('/cars/[brand]', 'page'); // brand pages list the listed generations
  revalidatePath('/discover/[theme]', 'page');
  return NextResponse.json({ generation: body.generation, listed: body.listed });
}
