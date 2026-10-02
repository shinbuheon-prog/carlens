// GET /api/v1/admin/publish-gate/{content_id} — publish_gate_report (EDITOR+): why the approve button is on or off.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { gateReport } from '@/lib/content/service';

export async function GET(_req: Request, ctx: { params: Promise<{ content_id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { content_id } = await ctx.params;
  const { data: c } = await g.client.from('contents').select('id').eq('id', content_id).maybeSingle();
  if (!c) return apiError(404, 'NOT_FOUND', 'content not found');
  try { return NextResponse.json(await gateReport(g.client, content_id)); } catch (e) { return apiError(500, 'DB_ERROR', (e as Error).message); }
}
