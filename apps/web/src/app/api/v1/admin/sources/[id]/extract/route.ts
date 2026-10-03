// POST /api/v1/admin/sources/{id}/extract — Entity Parser + Extractor (EDITOR+), bounded by config/agents.ts.
// The editor is checked with their own JWT; the agents run as SERVICE_AGENT on the service client.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { extractSource } from '@/lib/agents/extractor';
import { anthropicCall } from '@/lib/agents/llm';
import { runMatcher } from '@/lib/agents/matcher';

export const maxDuration = 300;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (!process.env.ANTHROPIC_API_KEY || !process.env.LLM_MODEL_EXTRACT) {
    return apiError(503, 'LLM_NOT_CONFIGURED', 'ANTHROPIC_API_KEY and LLM_MODEL_EXTRACT must be set on the server');
  }
  const { id } = await ctx.params;
  const svc = serviceClient();
  const r = await extractSource(svc, anthropicCall, id, g.editor.id);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  // T5.3: the code Matcher runs right after extraction (MATCHED or NEEDS_HUMAN); mapping stays with a person
  const match = r.status === 'EXTRACTED' && !r.needs_human ? await runMatcher(svc, r.review_id) : null;
  return NextResponse.json({ ...r, match });
}
