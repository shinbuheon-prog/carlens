// Plate detector (00 D-91 amendment, owner request 2026-10-05): before a checked photo is copied for the public, a
// vision agent proposes boxes around readable license plates; the boxes become the photo's blur regions and the copy
// is blurred. Bounded like every agent call (callAgent: retries, one workflow_runs row per attempt, job PLATE_DETECT,
// entity vehicle_image). Runs once per photo: a successful run (found or not) is never repeated, so an editor who
// cleared or redrew the boxes keeps the last word. A failed or unconfigured call leaves the photo as it was.
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { callAgent } from '../agents/client';
import type { LlmCall } from '../agents/llm';
import { fetchImage, mirrorPhoto, validRegions, type Fetcher, type Region } from './mirror';

const Output = z.object({ plates: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).max(8) });
export const PLATE_PAD = 0.25; // grow each box by 25% of its size per side: a slightly larger blur beats a readable edge

// pad and clamp to the image; drop boxes that are not plates in shape (zero area)
export function padPlates(boxes: Region[], pad = PLATE_PAD): Region[] {
  const out = boxes.filter((b) => b.w > 0 && b.h > 0).map((b) => {
    const x = Math.max(0, b.x - b.w * pad), y = Math.max(0, b.y - b.h * pad);
    const r = Math.min(1, b.x + b.w * (1 + pad)), btm = Math.min(1, b.y + b.h * (1 + pad));
    return { x, y, w: r - x, h: btm - y };
  });
  return validRegions(out) ?? [];
}

// done = one SUCCEEDED run (found or not). Failed attempts (model down, key missing) are retried on a later copy, up
// to PLATE_MAX_FAILED attempts in total; after that the editor's manual blur is the only path (NEEDS_HUMAN).
export const PLATE_MAX_FAILED = 6;
export async function plateState(svc: SupabaseClient, imageId: string): Promise<'DONE' | 'GAVE_UP' | 'OPEN'> {
  const { data } = await svc.from('workflow_runs').select('status').eq('job_type', 'PLATE_DETECT').eq('entity_id', imageId);
  const rows = (data ?? []) as { status: string }[];
  if (rows.some((r) => r.status === 'SUCCEEDED')) return 'DONE';
  return rows.length >= PLATE_MAX_FAILED ? 'GAVE_UP' : 'OPEN';
}

export type PlateResult = { ok: true; regions: Region[]; skipped?: 'ALREADY_DETECTED' | 'HAS_REGIONS' } | { ok: false; reason: string };

// image: the photo bytes (any size); resized to 1024 px wide before the call to keep tokens small
export async function detectPlates(svc: SupabaseClient, llm: LlmCall, imageId: string, image: ArrayBuffer, requestedBy: string | null = null): Promise<PlateResult> {
  const { data: row } = await svc.from('vehicle_images').select('id,blur_regions').eq('id', imageId).maybeSingle();
  if (!row) return { ok: false, reason: 'not found' };
  if (((row.blur_regions as Region[] | null) ?? []).length) return { ok: true, regions: row.blur_regions as Region[], skipped: 'HAS_REGIONS' };
  const state = await plateState(svc, imageId);
  if (state === 'DONE') return { ok: true, regions: [], skipped: 'ALREADY_DETECTED' };
  if (state === 'GAVE_UP') return { ok: false, reason: `NEEDS_HUMAN: plate detection failed ${PLATE_MAX_FAILED} times; draw the boxes by hand` };
  const sharp = (await import('sharp')).default;
  const jpeg = await sharp(Buffer.from(image)).resize({ width: 1024, withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const r = await callAgent({
    svc, llm, agent: 'plate_detector', job: 'PLATE_DETECT', sourceId: imageId, entityType: 'vehicle_image',
    input: `Find the license plates in this photo (vehicle_image ${imageId}).`, images: [{ mediaType: 'image/jpeg', data: jpeg.toString('base64') }],
    schema: Output, maxTokens: 400, requestedBy,
  });
  if (!r.ok) return { ok: false, reason: `${r.reason}: ${r.detail}` };
  const regions = padPlates(r.value.plates);
  if (regions.length) {
    const { error } = await svc.from('vehicle_images').update({ blur_regions: regions }).eq('id', imageId);
    if (error) return { ok: false, reason: error.message };
  }
  return { ok: true, regions };
}

// From the review sheet (before or after the check): fetch the photo, detect, and — if the photo is already public
// and boxes were found — drop the copy and re-make it blurred, as an editor's manual blur does.
export async function detectPlatesForImage(svc: SupabaseClient, llm: LlmCall, imageId: string, requestedBy: string | null, fetcher: Fetcher = fetch): Promise<PlateResult & { recopied?: boolean }> {
  const { data: row } = await svc.from('vehicle_images').select('id,image_url,human_checked,storage_path').eq('id', imageId).maybeSingle();
  if (!row?.image_url) return { ok: false, reason: 'not found' };
  const img = await fetchImage(row.image_url as string, 1024, fetcher);
  if (!img.ok) return img;
  const d = await detectPlates(svc, llm, imageId, img.body, requestedBy);
  if (d.ok && d.regions.length && !d.skipped && row.human_checked && row.storage_path) {
    await svc.from('vehicle_images').update({ storage_path: null }).eq('id', imageId);
    const m = await mirrorPhoto(svc, imageId, fetcher);
    return { ...d, recopied: m.ok };
  }
  return d;
}

// Fail-safe (2026-10-05): a photo may be marked checked (and so become public) only when its plates are handled —
// boxes saved, or one successful detection run. Without the model config the detector cannot run, so checking stops.
export function plateDetectionMissing(): string[] {
  return ['ANTHROPIC_API_KEY', 'LLM_MODEL_EXTRACT'].filter((k) => !process.env[k]?.trim());
}
export async function platesCleared(svc: SupabaseClient, imageId: string): Promise<boolean> {
  const { data } = await svc.from('vehicle_images').select('blur_regions').eq('id', imageId).maybeSingle();
  if (((data?.blur_regions as Region[] | null) ?? []).length) return true;
  return (await plateState(svc, imageId)) === 'DONE';
}

