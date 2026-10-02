// POST /api/v1/admin/consensus/recompute?generation=<slug> — ADMIN only (03 §2). votes -> snapshots, is_latest moved.
import { NextResponse, type NextRequest } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { recomputeGeneration } from '@carlens/consensus/recompute';

export async function POST(req: NextRequest) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  if (g.editor.role !== 'ADMIN') return apiError(403, 'FORBIDDEN', 'recompute is for ADMIN');
  const slug = req.nextUrl.searchParams.get('generation');
  if (!slug) return apiError(422, 'VALIDATION_FAILED', 'generation is required');
  const svc = serviceClient();
  const { data: gen } = await svc.from('generations').select('id').eq('slug', slug).maybeSingle();
  if (!gen) return apiError(404, 'NOT_FOUND', `generation ${slug}`);
  const r = await recomputeGeneration(svc, gen.id as string, new Date().toISOString(), g.editor.id);
  if (!r.ok) return apiError(500, r.code, r.message);
  return NextResponse.json({ generation: slug, as_of: r.as_of, stored: r.stored });
}
