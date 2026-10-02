// POST /api/v1/admin/claims/{id}/verify — FACT verification result (append-only, D-26).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { verifyClaim } from '@/lib/vehicles/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let b: { result?: string; method?: string; evidence_source_id?: string | null; note?: string | null };
  try { b = (await req.json()) as typeof b; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await verifyClaim(g.client, g.editor.id, id, { result: String(b.result ?? ''), method: String(b.method ?? ''), evidence_source_id: b.evidence_source_id ?? null, note: b.note ?? null });
  if (!r.ok) return apiError(r.status, r.code, r.message);
  return NextResponse.json(r, { status: 201 });
}
