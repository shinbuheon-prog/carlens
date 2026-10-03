// POST /api/v1/admin/contents/{id}/preview-token — issue a preview link for an unpublished content (D-19, EDITOR+).
// Only the token's sha256 is stored (contents.preview_token); issuing again revokes the previous link.
import { NextResponse } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { issuePreviewToken } from '@/lib/preview/token';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  const { data: c } = await g.client.from('contents').select('id,version,canonical_path,status').eq('id', id).maybeSingle();
  if (!c) return apiError(404, 'NOT_FOUND', 'content not found');
  let t;
  try { t = issuePreviewToken(c.id as string, c.version as number); } catch (e) { return apiError(503, 'PREVIEW_NOT_CONFIGURED', (e as Error).message); }
  const { error } = await g.client.from('contents').update({ preview_token: t.hash }).eq('id', id);
  if (error) return apiError(error.code === '42501' ? 403 : 422, error.code === '42501' ? 'FORBIDDEN' : 'DB_ERROR', error.message);
  return NextResponse.json({ url: `${c.canonical_path}?preview=${encodeURIComponent(t.token)}`, expires_at: t.expires_at, status: c.status }, { status: 201 });
}
