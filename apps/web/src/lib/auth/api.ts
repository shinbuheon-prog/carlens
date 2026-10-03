// Route-handler guard (defense in depth after proxy.ts): signed-in user with app_role ADMIN/EDITOR.
import type { SupabaseClient } from '@supabase/supabase-js';
import { userClient, currentEditor, type Editor } from '../db/user';
import { apiError } from '../http';

export async function requireEditor(): Promise<{ client: SupabaseClient; editor: Editor } | Response> {
  const client = await userClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return apiError(401, 'UNAUTHENTICATED', 'sign in first');
  const editor = await currentEditor(client);
  if (!editor) return apiError(403, 'FORBIDDEN', 'editor role required');
  return { client, editor };
}
