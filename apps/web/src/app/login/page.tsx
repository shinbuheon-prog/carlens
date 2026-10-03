import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { userClient } from '@/lib/db/user';

export const metadata: Metadata = { title: '로그인 · carlens', robots: { index: false, follow: false } };

function safeNext(v: unknown): string {
  const s = typeof v === 'string' ? v : '/admin';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/admin';
}

async function sendLink(formData: FormData) {
  'use server';
  const email = String(formData.get('email') ?? '').trim();
  const next = safeNext(formData.get('next'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`/login?error=email&next=${encodeURIComponent(next)}`);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  const supabase = await userClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
  });
  redirect(error ? `/login?error=send&next=${encodeURIComponent(next)}` : `/login?sent=1&next=${encodeURIComponent(next)}`);
}

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="text-xl font-bold">carlens 관리자 로그인</h1>
      <p className="mt-2 text-sm text-neutral-600">이메일로 받은 로그인 링크를 누르면 들어옵니다. 비밀번호는 없습니다.</p>
      {sp.sent ? (
        <p role="status" className="mt-4 rounded border border-emerald-600 p-3 text-sm">로그인 링크를 보냈습니다. 메일함을 확인하세요.</p>
      ) : null}
      {sp.error ? (
        <p role="alert" className="mt-4 rounded border border-red-600 p-3 text-sm">
          {sp.error === 'email' ? '이메일 형식을 확인하세요.' : sp.error === 'link' ? '링크가 만료되었거나 잘못되었습니다. 다시 받으세요.' : '링크를 보내지 못했습니다. 잠시 후 다시 시도하세요.'}
        </p>
      ) : null}
      <form action={sendLink} className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label htmlFor="email" className="text-sm font-medium">이메일</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="min-h-11 rounded border px-3" />
        <button type="submit" className="min-h-11 rounded bg-neutral-900 px-4 font-semibold text-white">로그인 링크 받기</button>
      </form>
    </main>
  );
}
