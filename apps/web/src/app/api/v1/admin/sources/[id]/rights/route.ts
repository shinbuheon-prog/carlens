// POST /api/v1/admin/sources/{id}/rights — a person sets rights_status and moves NEW -> RIGHTS_CHECK as HUMAN (D-31, D-22).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { confirmRights } from '@/lib/sources/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let rights = '';
  try { rights = String(((await req.json()) as { rights_status?: string }).rights_status ?? ''); } catch { /* validated below */ }
  // the transition runs on the editor's client; the service client is only used to log a DENIED row
  const r = await confirmRights(g.client, serviceClient(), g.editor.id, id, rights);
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json({ id, status: r.status, rights_status: rights });
}
