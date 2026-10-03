// POST /api/v1/admin/trims — add a KR trim (name as printed on the official price list).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { createKrTrim } from '@/lib/vehicles/service';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let b: { generation_id?: string; name?: string; fuel?: string | null; drivetrain?: string | null };
  try { b = (await req.json()) as typeof b; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!b.generation_id) return apiError(422, 'VALIDATION_FAILED', 'generation_id is required');
  const r = await createKrTrim(g.client, b.generation_id, { name: b.name ?? '', fuel: b.fuel ?? null, drivetrain: b.drivetrain ?? null });
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json(r, { status: 201 });
}
