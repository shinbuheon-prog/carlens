// POST /api/v1/admin/publications — { content_id } + Idempotency-Key (ADMIN). APPROVED -> SCHEDULED (HUMAN) ->
// PUBLISHED (SYSTEM; the DB checks the gate), then the page and the sitemap are revalidated.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { publishContent } from '@/lib/content/service';
import { revalidateContent } from '@/lib/public/revalidate';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'publishing is for ADMIN');
  let body: { content_id?: string };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!body.content_id) return apiError(422, 'VALIDATION_FAILED', 'content_id is required');
  const r = await publishContent(g.client, serviceClient(), g.editor.id, body.content_id, req.headers.get('idempotency-key') ?? '');
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  revalidateContent(r.canonical_path);
  return NextResponse.json(r, { status: r.repeated ? 200 : 201 });
}
