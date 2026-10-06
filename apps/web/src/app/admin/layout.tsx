import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { userClient, currentEditor } from '@/lib/db/user';

export const metadata: Metadata = { title: '관리자 · carlens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const NAV = [
  { href: '/admin/sources', label: 'Source Inbox' } as { href: string; label: string; soon?: string },
  { href: '/admin/claims', label: 'Claim Review' },
  { href: '/admin/vehicles/g60', label: 'Fact Check' },
  { href: '/admin/mappings', label: 'Trim Mapping' },
  { href: '/admin/consensus/g60', label: 'Consensus' },
  { href: '/admin/publish', label: 'Publish Queue' },
  { href: '/admin/catalog', label: 'Catalog' },
  { href: '/admin/growth', label: 'Growth' },
  { href: '/admin/partners', label: 'Partners' },
  { href: '/admin/videos', label: 'Videos' },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // proxy.ts already returned 403; this is the second check on the server render
  const editor = await currentEditor(await userClient());
  if (!editor) notFound();
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <a href="/admin" className="font-bold">carlens admin</a>
          <nav aria-label="관리자 메뉴" className="flex flex-wrap gap-4 text-sm">
            {NAV.map((n) => (
              n.soon
                ? <span key={n.href} className="text-neutral-400" title={`Session ${n.soon.slice(1)}에서 구현`}>{n.label}</span>
                : <a key={n.href} href={n.href} className="underline-offset-4 hover:underline">{n.label}</a>
            ))}
          </nav>
          <span className="ml-auto text-xs text-neutral-500">{editor.email} · {editor.role} · <a className="underline" href="/auth/signout">로그아웃</a></span>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
    </div>
  );
}
