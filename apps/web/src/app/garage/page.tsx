// /garage — Dream Garage (Phase 2, 04 §1, 00 D-85). Per-browser and anonymous, so never indexed.
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';
import { GarageView } from '@/components/browse/garage-view';

export const metadata: Metadata = { title: 'My Garage · carlens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function GaragePage() {
  return (
    <BrowseFrame current="garage">
      <main>
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-4"><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">My Garage</h1></div>
        <GarageView />
      </main>
    </BrowseFrame>
  );
}
