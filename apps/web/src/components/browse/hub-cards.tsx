// Vehicle hub "데이터 카드" section (S15, 00 D-82): the price and spec cards the server draws from v_browse_hub
// (/cars/{b}/{m}/cards/*.png). Thumbnails open the full-size PNG in a new tab; a download link gives it a file name.
// No carousel, no autoplay, no transition (prefers-reduced-motion needs nothing to respect). Nothing renders when
// the hub has no card data.
import type { DataCard } from '@/lib/public/card-data';

export function HubCards({ brand, model, cards }: { brand: string; model: string; cards: DataCard[] }) {
  if (!cards.length) return null;
  const base = `/cars/${brand}/${model}/cards`;
  return (
    <section aria-labelledby="cards-h" className="flex flex-col gap-3" data-data-cards>
      <h2 id="cards-h" className="text-lg font-semibold">데이터 카드</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const label = c.kind === 'price' ? (c.parts > 1 ? `국내 공식 가격 ${c.part}/${c.parts}` : '국내 공식 가격') : '국내 공식 제원';
          return (
            <li key={c.id} className="flex flex-col gap-2 rounded-xl border border-[var(--cl-line)] bg-white p-3" data-data-card={c.id}>
              <a href={`${base}/${c.id}.png`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-[var(--cl-line)]">
                <img src={`${base}/${c.id}.svg`} alt={`${c.name} ${label} 카드`} width={1080} height={1350} loading="lazy" className="h-auto w-full" data-card-thumb={c.id} />
              </a>
              <p className="text-sm font-medium">{label}</p>
              <p className="flex flex-wrap gap-x-3 text-xs text-[var(--cl-ink-2)]">
                <a href={`${base}/${c.id}.png`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">원본 크기로 열기 ↗</a>
                <a href={`${base}/${c.id}.png`} download={`${brand}-${model}-${c.id}.png`} className="underline underline-offset-2" data-card-download={c.id}>내려받기</a>
                <a href={`${base}/${c.id}.svg`} className="underline underline-offset-2">SVG</a>
              </p>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-[var(--cl-muted)]">공식 가격표·제원으로 그린 카드입니다. 출처와 확인일은 카드 안에 있습니다.</p>
    </section>
  );
}
