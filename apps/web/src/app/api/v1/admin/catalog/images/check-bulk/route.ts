// POST /api/v1/admin/catalog/images/check-bulk — { ids } an editor has looked at on the review sheet (00 D-83).
// Each row is still marked by the signed-in editor as themselves (the DB trigger checks auth.uid() per row);
// copies into our bucket (D-91) run after the response, a few at a time; the sheet then calls the mirror route.
import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { checkPhoto } from '@/lib/catalog/service';
import { serviceClient } from '@/lib/db/server';
import { mirrorPending } from '@/lib/catalog/mirror';
import { anthropicCall } from '@/lib/agents/llm';
import { platesCleared } from '@/lib/catalog/plates';

export const maxDuration = 60;
const MAX_IDS = 200;

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let body: { ids?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)) : [];
  if (!ids.length || ids.length > MAX_IDS) return apiError(422, 'VALIDATION_FAILED', `ids: 1..${MAX_IDS} uuids`);
  const failed: { id: string; message: string }[] = [];
  let checked = 0;
  const svc = serviceClient();
  for (const id of ids) {
    // D-97 fail-safe: the sheet runs the detector first; a photo whose plates are not handled is not checked
    if (!(await platesCleared(svc, id))) { failed.push({ id, message: '번호판 감지 전(설정 확인 또는 블러 편집 필요)' }); continue; }
    const r = await checkPhoto(g.client, g.editor.id, id, true);
    if (r.ok) checked++; else failed.push({ id, message: r.message });
  }
  revalidatePath('/discover');
  if (checked) after(async () => { const res = await mirrorPending(serviceClient(), 3, fetch, 800, anthropicCall); if (res.some((x) => x.result.ok)) revalidatePath('/discover'); });
  return NextResponse.json({ checked, failed });
}
