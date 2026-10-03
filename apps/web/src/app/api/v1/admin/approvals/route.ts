// POST /api/v1/admin/approvals — { content_id, decision: APPROVE|REJECT, note } by ADMIN (HUMAN). Stores the current
// content_hash; APPROVE needs REVIEW_REQUIRED and every gate check except the approval itself.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { decideContent } from '@/lib/content/service';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'approvals are recorded by ADMIN');
  let body: { content_id?: string; decision?: string; note?: string | null };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!body.content_id || (body.decision !== 'APPROVE' && body.decision !== 'REJECT')) return apiError(422, 'VALIDATION_FAILED', 'content_id and decision APPROVE|REJECT are required');
  const r = await decideContent(g.client, serviceClient(), g.editor.id, body.content_id, body.decision, body.note ?? null);
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json({ content_id: body.content_id, status: r.status, entity_hash: r.entity_hash }, { status: 201 });
}
