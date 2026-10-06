// POST /api/v1/admin/mappings/bulk { review_ids } — a person confirms the shown plan for the ticked reviews (00 D-119).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { bulkConfirm } from '@/lib/mappings/bulk';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let body: { review_ids?: unknown };
  try { body = (await req.json()) as { review_ids?: unknown }; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const ids = Array.isArray(body.review_ids) ? body.review_ids.filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
  if (!ids.length) return apiError(422, 'VALIDATION_FAILED', 'review_ids required');
  return NextResponse.json({ results: await bulkConfirm(g.client, serviceClient(), g.editor.id, ids) });
}
