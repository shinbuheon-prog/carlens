// POST /api/v1/admin/sources — register a source (EDITOR+). Duplicate url_hash -> 409 (03 §2).
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { registerSource, type RegisterInput } from '@/lib/sources/service';

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let body: RegisterInput;
  try { body = (await req.json()) as RegisterInput; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const r = await registerSource(g.client, body);
  if (!r.ok) return apiError(r.status, r.code, r.message, r.details);
  return NextResponse.json({ id: r.id, url_hash: r.url_hash, status: 'NEW' }, { status: 201 });
}
