// GET /api/v1/vehicles/{brand}/{model} — hub data from v_vehicle_hub only (03 §2, G6). Published generations only.
import { NextResponse } from 'next/server';
import { apiError } from '@/lib/http';
import { anonClient } from '@/lib/public/data';

export const revalidate = 3600;

export async function GET(_req: Request, ctx: { params: Promise<{ brand: string; model: string }> }) {
  const { brand, model } = await ctx.params;
  const { data, error } = await anonClient().from('v_vehicle_hub').select('*').eq('brand_slug', brand).eq('model_slug', model).order('generation_slug');
  if (error) return apiError(500, 'DB_ERROR', error.message);
  if (!data?.length) return apiError(404, 'NOT_FOUND', `${brand}/${model}`);
  return NextResponse.json({ generated_at: new Date().toISOString(), generations: data });
}
