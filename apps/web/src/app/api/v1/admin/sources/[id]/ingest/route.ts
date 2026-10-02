// POST /api/v1/admin/sources/{id}/ingest — ARTICLE: robots + one fetch; MANUAL_*: store the given text (03 §2).
// The editor is checked with their own JWT; the work runs as SYSTEM on the service client (D-32).
// A failed fetch answers 200 + { fallback: 'MANUAL_TEXT' } and records fetch_error (CLAUDE.md rule 12).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { ingestSource } from '@/lib/sources/service';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let text: string | null = null;
  try { text = ((await req.json()) as { text?: string }).text ?? null; } catch { text = null; }
  const r = await ingestSource(serviceClient(), id, g.editor.id, text);
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json(r);
}
