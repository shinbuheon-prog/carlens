// Magic-link login through the local mail catcher (Mailpit, part of `supabase start`). Local stack only.
import { execFileSync } from 'node:child_process';
import type { Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

// `supabase status` occasionally fails under memory pressure (Windows + Docker): read it once per worker, retry 3 times
let cachedStatus: Record<string, string> | null = null;
function status(): Record<string, string> {
  if (cachedStatus) return cachedStatus;
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
      cachedStatus = Object.fromEntries([...out.matchAll(/^([A-Z_]+)="?([^"\n]*)"?$/gm)].map((m) => [m[1]!, m[2]!]));
      return cachedStatus;
    } catch (e) {
      last = e;
      execFileSync(process.execPath, ['-e', 'setTimeout(() => {}, 2000)']);
    }
  }
  throw last;
}

// SYNTHETIC user (@carlens.test). role null = signed-in account without a users row (no app_role).
export async function ensureUser(name: string, role: 'ADMIN' | 'EDITOR' | null): Promise<string> {
  const env = status();
  const svc = createClient(env.API_URL!, env.SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `${name}@carlens.test`;
  const { data: list } = await svc.auth.admin.listUsers({ perPage: 1000 });
  let uid = list?.users.find((u) => u.email === email)?.id;
  if (!uid) {
    const { data, error } = await svc.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    uid = data.user!.id;
  }
  if (role) await svc.from('users').upsert({ id: uid, display_name: `SYNTHETIC ${name}`, app_role: role, active: true });
  else await svc.from('users').delete().eq('id', uid);
  return email;
}

async function latestLink(mailpit: string, email: string, since: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const list = (await res.json()) as { messages?: { ID: string; Created: string }[] };
    // the newest mail sent after this login started (a little clock slack); older links of the same account are ignored
    const msg = (list.messages ?? []).filter((m) => Date.parse(m.Created) >= since - 500).sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created))[0];
    if (msg) {
      const full = (await (await fetch(`${mailpit}/api/v1/message/${msg.ID}`)).json()) as { Text?: string; HTML?: string };
      const m = `${full.Text ?? ''} ${full.HTML ?? ''}`.match(/https?:\/\/[^\s"'<>)]+\/auth\/v1\/verify[^\s"'<>)]*/);
      if (m) {
        await fetch(`${mailpit}/api/v1/messages`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: [msg.ID] }) }).catch(() => undefined); // used once
        return m[0].replace(/&amp;/g, '&');
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no magic link for ${email} in Mailpit`);
}

export async function loginViaMagicLink(page: Page, email: string, next = '/admin'): Promise<void> {
  const env = status();
  const since = Date.now();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('이메일').fill(email);
  await page.getByRole('button', { name: '로그인 링크 받기' }).click();
  await page.getByRole('status').filter({ hasText: '로그인 링크를 보냈습니다' }).waitFor();
  const link = await latestLink(env.MAILPIT_URL ?? env.INBUCKET_URL!, email, since);
  await page.goto(link);
  await page.waitForURL((u) => !u.pathname.startsWith('/auth/'), { timeout: 30_000 });
}
