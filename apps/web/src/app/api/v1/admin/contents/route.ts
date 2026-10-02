// POST /api/v1/admin/contents — run the Writer and store a DRAFT (EDITOR+, T9.3). Uncited or lint-failing output -> 422,
// nothing stored. The Writer runs as SERVICE_AGENT on the service client; the editor is recorded as requested_by.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { anthropicCall } from '@/lib/agents/llm';
import { createDraft, type DraftInput } from '@/lib/content/service';

export const maxDuration = 300;

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (!process.env.ANTHROPIC_API_KEY || !process.env.LLM_MODEL_WRITE) {
    return apiError(503, 'LLM_NOT_CONFIGURED', 'ANTHROPIC_API_KEY and LLM_MODEL_WRITE must be set on the server');
  }
  let body: Partial<DraftInput>;
  try { body = (await req.json()) as Partial<DraftInput>; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (!body.page_type || !Array.isArray(body.generations)) return apiError(422, 'VALIDATION_FAILED', 'page_type and generations[] are required');
  const r = await createDraft(serviceClient(), anthropicCall, { page_type: body.page_type, generations: body.generations.map(String) }, g.editor.id);
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json(r, { status: 201 });
}
