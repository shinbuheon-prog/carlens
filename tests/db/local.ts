// Local Supabase helpers for DB integration tests (pnpm test:db). Local stack only (supabase start);
// keys come from `supabase status -o env` at run time and are never written to the repo.
// Every user here is SYNTHETIC (@carlens.test, a reserved TLD).
import { execFileSync, spawnSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type LocalEnv = { url: string; anon: string; service: string };
let env: LocalEnv | null = null;

export function localEnv(): LocalEnv {
  if (env) return env;
  let out = '';
  try {
    out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    throw new Error('local Supabase is not running: start Docker, then `pnpm db:start`');
  }
  const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1];
  const url = get('API_URL');
  const anon = get('ANON_KEY');
  const service = get('SERVICE_ROLE_KEY');
  if (!url || !anon || !service) throw new Error('supabase status did not return API_URL / ANON_KEY / SERVICE_ROLE_KEY');
  env = { url, anon, service };
  // the app modules read these
  process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anon;
  process.env.SUPABASE_SERVICE_ROLE_KEY = service;
  return env;
}

export function service(): SupabaseClient {
  const e = localEnv();
  return createClient(e.url, e.service, { auth: { persistSession: false, autoRefreshToken: false } });
}

const PASSWORD = 'synthetic-local-only-0';

// Creates (or reuses) a synthetic auth user, sets users.app_role (null = no users row), returns a signed-in client.
export async function signedIn(name: string, role: 'ADMIN' | 'EDITOR' | null): Promise<{ client: SupabaseClient; uid: string }> {
  const e = localEnv();
  const svc = service();
  const email = `${name}@carlens.test`;
  const { data: list } = await svc.auth.admin.listUsers({ perPage: 1000 });
  let uid = list?.users.find((u) => u.email === email)?.id;
  if (!uid) {
    const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (error) throw error;
    uid = data.user!.id;
  }
  if (role) await svc.from('users').upsert({ id: uid, display_name: `SYNTHETIC ${name}`, app_role: role, active: true });
  else await svc.from('users').delete().eq('id', uid);
  const client = createClient(e.url, e.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return { client, uid };
}

// Seed master data from supabase/seed (generations g60, w214, …) once per run.
let seeded = false;
export function ensureSeeded(): void {
  if (seeded) return;
  const r = spawnSync(process.execPath, ['scripts/seed.ts'], { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env } });
  if (r.status !== 0) throw new Error(`seed failed: ${r.stdout}${r.stderr}`);
  seeded = true;
}

// Local DB superuser SQL (docker exec psql) for test-only steps that the app never does directly,
// e.g. moving a SYNTHETIC content to PUBLISHED without the full S9 flow. Local container only.
export function sqlLocal(sql: string): string {
  return execFileSync('docker', ['exec', '-i', 'supabase_db_carlens', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { encoding: 'utf8' });
}
export function forceContentStatus(contentId: string, status: string): void {
  if (!/^[0-9a-f-]{36}$/.test(contentId) || !/^[A-Z_]+$/.test(status)) throw new Error('bad args');
  sqlLocal(`begin; set local carlens.in_transition = 'on'; update contents set status = '${status}', published_at = case when '${status}' = 'PUBLISHED' then now() else published_at end where id = '${contentId}'; commit;`);
}
