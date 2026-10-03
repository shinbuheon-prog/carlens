import type { Metadata } from 'next';

export const metadata: Metadata = { title: '권한 없음 · carlens', robots: { index: false, follow: false } };

export default function Forbidden() {
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-bold">403 · 권한이 없습니다</h1>
      <p className="mt-3 text-sm text-neutral-600">
        관리자 화면은 편집자(EDITOR)나 관리자(ADMIN) 역할이 있는 계정만 쓸 수 있습니다. 역할은 운영자가 부여합니다.
      </p>
      <p className="mt-4 text-sm">
        <a className="underline" href="/auth/signout">로그아웃</a>
      </p>
    </main>
  );
}
