// POST /api/v1/admin/catalog/images/{id}/check — { checked } by an editor, as themselves (00 D-83).
import { NextResponse, after } from 'next/server';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { checkPhoto } from '@/lib/catalog/service';
import { revalidatePath } from 'next/cache';
import { serviceClient } from '@/lib/db/server';
import { mirrorPhoto } from '@/lib/catalog/mirror';
import { anthropicCall } from '@/lib/agents/llm';
import { detectPlatesForImage, plateDetectionMissing, platesCleared } from '@/lib/catalog/plates';

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  let body: { checked?: boolean };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  if (typeof body.checked !== 'boolean') return apiError(422, 'VALIDATION_FAILED', 'checked is required');
  // D-97 fail-safe: plates are handled before the photo can become public (detect now if needed)
  if (body.checked && !(await platesCleared(serviceClient(), id))) {
    const missing = plateDetectionMissing();
    if (missing.length) return apiError(503, 'PLATE_DETECT_NOT_CONFIGURED', `번호판 자동 감지 설정이 없습니다(Vercel 환경변수 ${missing.join(', ')}). 블러 편집으로 직접 가리거나 설정 후 다시 확인하세요`);
    const d = await detectPlatesForImage(serviceClient(), anthropicCall, id, g.editor.id);
    if (!d.ok) return apiError(409, 'PLATE_CHECK_REQUIRED', `번호판 감지 실패: ${d.reason}`);
  }
  const r = await checkPhoto(g.client, g.editor.id, id, body.checked);
  if (!r.ok) return apiError(r.status, r.code, r.message);
  revalidatePath('/discover'); // card photos come from checked images only
  // D-91: copy the checked photo into our bucket after the response (the check itself never waits on Commons)
  if (body.checked) after(async () => { const m = await mirrorPhoto(serviceClient(), id, fetch, anthropicCall); if (m.ok) revalidatePath('/discover'); else console.warn(`mirror ${id}: ${m.reason}`); });
  return NextResponse.json({ id, checked: body.checked });
}
