// /discover/{theme} — one browse theme on its own URL (lib/public/themes; strategy P0-4): the listed cars that match a
// plain attribute rule, ordered by official starting price (said on the page, not a ranking), with the rule, a few
// facts and links to the other themes. Below the theme's minimum the page stays reachable but noindex and out of
// the sitemap.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BrowseFrame } from '@/components/browse/chrome';
import { CarCard } from '@/components/browse/car-card';
import { anonClient } from '@/lib/public/data';
import { discoverCards, priceRange } from '@/lib/public/browse';
import { pageMetadata } from '@/lib/public/route-meta';
import { breadcrumbLd, ldJson } from '@/lib/public/json-ld';
import { THEMES, themeBySlug, themeCards } from '@/lib/public/themes';

export const revalidate = 3600;
export const dynamicParams = false;
export function generateStaticParams() { return THEMES.map((t) => ({ theme: t.slug })); }

type P = { params: Promise<{ theme: string }> };

async function load(slug: string) {
  const t = themeBySlug(slug);
  if (!t) return null;
  const all = await discoverCards(anonClient());
  return { t, all, cards: themeCards(all, t) };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { theme } = await params;
  const d = await load(theme);
  if (!d) return { title: 'carlens', robots: { index: false } };
  const m = pageMetadata(`${d.t.title} · 국내 판매 수입차`, `${d.t.rule} ${d.cards.length}개 차종의 공식 가격 범위와 사진을 한곳에서 둘러보세요.`, `/discover/${d.t.slug}`, d.cards.length < d.t.min);
  return { ...m, openGraph: { ...m.openGraph, images: [{ url: '/discover/share-card.png', width: 1200, height: 630, alt: `carlens ${d.t.title}` }] } };
}

export default async function ThemePage({ params }: P) {
  const { theme } = await params;
  const d = await load(theme);
  if (!d) notFound();
  const { t, all, cards } = d;
  const priced = cards.filter((c) => c.start_price != null);
  const range = priced.length ? priceRange(Math.min(...priced.map((c) => c.start_price!)), Math.max(...priced.map((c) => c.top_price ?? c.start_price!))) : null;
  const brands = new Set(cards.map((c) => c.brand_slug)).size;
  const others = THEMES.filter((x) => x.slug !== t.slug).map((x) => ({ x, n: all.filter(x.test).length })).filter((o) => o.n >= o.x.min);
  const facts: [string, string][] = [['차종', `${cards.length}개`], ['브랜드', `${brands}개`], ['공식 가격 범위', range ?? '확인 전']];
  return (
    <BrowseFrame current="discover">
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6" data-theme-page={t.slug}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: '구경하기', path: '/discover' }, { name: t.title, path: `/discover/${t.slug}` }])) }} />
        <nav aria-label="경로" className="text-xs text-[var(--cl-muted)]"><a href="/discover" className="underline">구경하기</a> › {t.title}</nav>
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
          <p className="text-[var(--cl-ink-2)]" data-theme-rule>{t.rule}를 모았습니다. 공식 시작 가격 순으로 놓았으며 순위가 아닙니다.</p>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-[var(--cl-line)] bg-[var(--cl-line)]">
            {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-0.5 bg-white p-3"><dt className="text-xs text-[var(--cl-muted)]">{k}</dt><dd className="cl-num text-sm font-semibold sm:text-base">{v}</dd></div>)}
          </dl>
        </header>
        {cards.length
          ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" data-grid>{cards.map((c, i) => <CarCard key={c.generation_id} c={c} eager={i < 6} list row={t.key} />)}</div>
          : <p className="rounded-xl border border-dashed border-[var(--cl-line)] p-8 text-center text-[var(--cl-muted)]">아직 이 조건에 맞는 공개 차종이 없습니다.</p>}
        {others.length ? (
          <nav aria-labelledby="other-h" className="flex flex-col gap-2 border-t border-[var(--cl-line)] pt-5">
            <h2 id="other-h" className="text-base font-semibold">다른 조건으로 보기</h2>
            <div className="flex flex-wrap gap-2">{others.map(({ x, n }) => <a key={x.slug} href={`/discover/${x.slug}`} className="cl-chip" data-other-theme={x.slug}>{x.title} <span className="cl-num text-xs opacity-70">{n}</span></a>)}</div>
          </nav>
        ) : null}
      </main>
    </BrowseFrame>
  );
}
