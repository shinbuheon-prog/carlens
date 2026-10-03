// Signed-in user's client (D-22): every HUMAN transition and editor write goes through this,
// so RLS and transition() see auth.uid(). Never mixed with the service-role client.
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from './env';

export async function userClient(): Promise<SupabaseClient> {
  const { url, anonKey } = publicEnv();
  const store = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Server Components cannot set cookies; proxy.ts refreshes the session there.
        try { for (const { name, value, options } of list) store.set(name, value, options); } catch { /* read-only context */ }
      },
    },
  });
}

export type Editor = { id: string; email: string | null; role: 'ADMIN' | 'EDITOR' };

// The signed-in user with app_role ADMIN/EDITOR, or null. Role comes from the DB (current_app_role()).
export async function currentEditor(client: SupabaseClient): Promise<Editor | null> {
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const { data: role } = await client.rpc('current_app_role');
  if (role !== 'ADMIN' && role !== 'EDITOR') return null;
  return { id: user.id, email: user.email ?? null, role };
}
