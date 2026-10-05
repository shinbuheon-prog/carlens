// POST /api/v1/admin/catalog/images/detect-plates — { ids: [...] } (at most 4): the plate detector proposes blur boxes
// for each photo (lib/catalog/plates). Editors only; the boxes show in the review sheet and can be redrawn or cleared.
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireEditor } from '@/lib/auth/api';
import { apiError } from '@/lib/http';
import { serviceClient } from '@/lib/db/server';
import { anthropicCall } from '@/lib/agents/llm';
import { detectPlatesForImage, plateDetectionMissing, platesCleared } from '@/lib/catalog/plates';

export const maxDuration = 60;
const MAX_IDS = 4;

export async function POST(req: Request) {
  const g = await requireEditor();
  if (g instanceof Response) return g;
  let body: { ids?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return apiError(422, 'VALIDATION_FAILED', 'JSON body required'); }
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)) : [];
  if (!ids.length || ids.length > MAX_IDS) return apiError(422, 'VALIDATION_FAILED', `ids: 1..${MAX_IDS} photo ids`);
  const svc = serviceClient();
  // photos already handled (boxes saved or a successful run) need no model; only the rest need the configuration
  const cleared = new Set<string>();
  for (const id of ids) if (await platesCleared(svc, id)) cleared.add(id);
  const missing = plateDetectionMissing();
  if (missing.length && cleared.size < ids.length) return apiError(503, 'PLATE_DETECT_NOT_CONFIGURED', `Vercel 환경변수 ${missing.join(', ')}가 없어 번호판을 찾을 수 없습니다`);
  const results = [];
  for (const id of ids) {
    if (cleared.has(id)) { results.push({ id, regions: [], skipped: 'ALREADY_HANDLED', recopied: false }); continue; }
    const r = await detectPlatesForImage(svc, anthropicCall, id, g.editor.id);
    results.push(r.ok ? { id, regions: r.regions, skipped: r.skipped ?? null, recopied: r.recopied ?? false } : { id, error: r.reason });
  }
  if (results.some((r) => 'recopied' in r && r.recopied)) revalidatePath('/discover');
  return NextResponse.json({ results });
}
