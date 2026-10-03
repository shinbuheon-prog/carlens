// POST /api/v1/admin/mappings — a person confirms the trim mapping + 14-axis applicability; review -> MAPPED (HUMAN).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { confirmMapping, type ConfirmInput } from '@/lib/mappings/service';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let body: ConfirmInput;
  try { body = (await req.json()) as ConfirmInput; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await confirmMapping(g.client, serviceClient(), g.editor.id, body);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json(r, { status: 201 });
}
