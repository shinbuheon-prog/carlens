// POST /api/v1/admin/trims/{id}/prices — new price row; the open row is closed the day before (T5.1).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { addPrice } from '@/lib/vehicles/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let b: { price?: number; valid_from?: string; source_id?: string | null };
  try { b = (await req.json()) as typeof b; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await addPrice(g.client, id, { price: Number(b.price), valid_from: String(b.valid_from ?? ''), source_id: b.source_id ?? null });
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json(r, { status: 201 });
}
