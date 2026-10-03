// Server-side preview gate (00 PREVIEW, C-06): find the content for a canonical path, check the token, and hand back
// the service client for the v_*_preview views. Only called for requests that carried ?preview= (proxy.ts rewrite).
import type { SupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '../db/server';
import { verifyPreviewToken } from './token';
import type { PublishedContent } from '../public/data';

export async function previewContent(canonicalPath: string, token: string | undefined): Promise<{ content: PublishedContent; db: SupabaseClient } | null> {
  if (!token) return null;
  const db = serviceClient();
  const { data } = await db.from('contents').select('id,page_type,canonical_path,title,version,published_at,updated_at,body,preview_token,status,generation_ids').eq('canonical_path', canonicalPath).maybeSingle();
  if (!data) return null;
  let check;
  try { check = verifyPreviewToken(token, { id: data.id as string, version: data.version as number, preview_token: (data.preview_token as string | null) ?? null }); } catch { return null; }
  if (!check.ok) return null;
  const { data: gens } = await db.from('generations').select('id,slug').in('id', data.generation_ids as string[]);
  const slugs = (data.generation_ids as string[]).map((id) => (gens ?? []).find((g) => g.id === id)?.slug as string);
  return {
    db,
    content: { content_id: data.id as string, page_type: data.page_type as string, canonical_path: data.canonical_path as string, title: data.title as string | null, version: data.version as number, published_at: data.published_at as string | null, updated_at: data.updated_at as string, body: data.body as PublishedContent['body'], generation_slugs: slugs },
  };
}
