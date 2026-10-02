// The ONLY module that reads SUPABASE_SERVICE_ROLE_KEY (CLAUDE.md rule 5, 03 §1).
// Server code only: SYSTEM / SERVICE_AGENT work (ingest, agents, logging). Human actions use ./user.ts (D-22).
// tests/guard-service-role.test.ts fails if any other file under apps/web/src mentions the key.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

if (typeof window !== 'undefined') throw new Error('src/lib/db/server.ts must never be bundled for the browser');

let cached: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set on the server');
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}
