import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { siteUrl } from '@/lib/public/labels';

export const metadata: Metadata = {
  title: 'carlens',
  // share images are given as paths; resolve them against the public site URL
  metadataBase: new URL(siteUrl()),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-white text-gray-900">{children}</body>
    </html>
  );
}
