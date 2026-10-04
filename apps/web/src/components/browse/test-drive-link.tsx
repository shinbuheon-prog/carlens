'use client';
// D-92: the brand's own test-drive page. Link out only (no form, no personal data, no fee), same button for every brand.
import { track } from '@/lib/events/track';

export function TestDriveLink({ href, brand, generation }: { href: string; brand: string; generation: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-test-drive={brand}
      onClick={() => track('OUTBOUND_CLICK', { payload: { kind: 'TEST_DRIVE', brand, generation } })}
      className="inline-flex h-12 items-center rounded-full border border-[var(--cl-line)] bg-white px-4 text-sm">
      공식 홈페이지에서 시승 신청 ↗
    </a>
  );
}
