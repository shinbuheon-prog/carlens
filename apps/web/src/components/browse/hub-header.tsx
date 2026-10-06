// Vehicle hub header for browse surfaces (04 §1 Phase 2, benchmark hub-header spec): gallery 7/12 · facts 5/12,
// price ladder (static dots, prices ascending, no "best trim" mark), next car row from curated edges (D-84).
import type { BrowseHub, NextCar, VehicleImage } from '@/lib/public/browse';
import { BODY_KO, EDGE_KO, FUEL_KO, imageSrc, officialLink, priceRange, VAT_NOT_STATED_KO, wonShort } from '@/lib/public/browse';
import { CarPhoto } from './car-card';
import { Gallery } from './gallery';
import { SaveButton } from './garage';
import { TestDriveLink } from './test-drive-link';
import { SpecBlock } from './spec-block';
import { NextCarLink } from './next-car-link';
import { SourceCheckBadge } from './source-check-badge';

const kst = (s: string) => new Date(s).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

export function PriceLadder({ hub, failed = [] }: { hub: BrowseHub; failed?: readonly string[] }) {
  const t = hub.kr_trims;
  if (!t.length) return <p className="text-sm text-[var(--cl-muted)]">공식 가격표 대조가 끝난 국내 트림이 아직 없습니다.</p>;
  const lo = t[0]!.price, hi = t[t.length - 1]!.price;
  const x = (p: number) => (hi === lo ? 50 : 2 + ((p - lo) / (hi - lo)) * 96);
  const fuels = [...new Set(t.map((r) => r.fuel ?? 'unknown'))];
  const color: Record<string, string> = { gasoline: '#111214', diesel: '#6b6e76', phev: '#0b5cff', hev: '#0b8f6a', ev: '#0b8f6a', unknown: '#a0a3a8' };
  const sources = [...new Set(t.map((r) => r.official_source_url).filter(Boolean) as string[])];
  // dots closer than GAP % would overlap: lift them to the next lane above the line (static, no animation)
  const GAP = 2.2;
  const last: number[] = [];
  const lanes = t.map((r) => {
    const p = x(r.price);
    let lane = last.findIndex((q) => p - q >= GAP);
    if (lane < 0) lane = last.length;
    last[lane] = p;
    return { r, lane: Math.min(lane, 2) };
  });
  return (
    <div className="flex flex-col gap-3" data-price-ladder>
      <div className="relative h-20" role="img" aria-label={`국내 트림 ${t.length}개, ${wonShort(lo)}원부터 ${wonShort(hi)}원까지`}>
        <div className="absolute inset-x-0 top-[50px] h-px bg-[var(--cl-line)]" />
        {lanes.map(({ r, lane }) => (
          <span key={r.trim_id} title={`${r.name} ${wonShort(r.price)}원`} data-ladder-lane={lane} className="absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full ring-2 ring-white"
            style={{ left: `${x(r.price)}%`, top: `${43 - lane * 16}px`, background: color[r.fuel ?? 'unknown'] ?? '#a0a3a8' }} />
        ))}
        <span className="cl-num absolute left-0 top-[60px] text-xs text-[var(--cl-muted)]">{wonShort(lo)}원</span>
        <span className="cl-num absolute right-0 top-[60px] text-xs text-[var(--cl-muted)]">{wonShort(hi)}원</span>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-[var(--cl-ink-2)]">{fuels.map((f) => <span key={f} className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ background: color[f] ?? '#a0a3a8' }} />{FUEL_KO[f] ?? '연료 미표기'}</span>)}</div>
      <div className="overflow-x-auto rounded-xl border border-[var(--cl-line)] bg-white">
        <table className="w-full text-sm" data-trim-table>
          <thead className="text-left text-xs text-[var(--cl-muted)]"><tr><th className="p-3 font-medium">트림</th><th className="p-3 font-medium">연료 · 구동</th><th className="p-3 text-right font-medium">가격</th></tr></thead>
          <tbody>
            {t.map((r) => (
              <tr key={r.trim_id} className="border-t border-[var(--cl-line)]">
                <td className="p-3 font-medium">{r.name}</td>
                <td className="p-3 text-[var(--cl-ink-2)]">{[r.fuel ? FUEL_KO[r.fuel] ?? r.fuel : null, r.drivetrain].filter(Boolean).join(' · ')}</td>
                <td className="cl-num p-3 text-right font-semibold">{r.price.toLocaleString('ko-KR')}원{r.vat_status === 'NOT_STATED' ? <span className="block text-[11px] font-normal text-[var(--cl-muted)]">{VAT_NOT_STATED_KO}</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--cl-muted)]">
        가격 기준 {kst(t[0]!.valid_from)}~ · 확인 {kst(t.map((r) => r.verified_at).sort().at(-1)!)} · 옵션·등록비·프로모션 제외 ·{' '}
        {t.some((r) => r.vat_status === 'NOT_STATED') ? <>공식 페이지에 표시된 소비자 가격이며 VAT 포함 여부는 표기되어 있지 않습니다 ·{' '}</> : null}
        {sources.map((u, k) => <span key={u}>{k ? ' · ' : ''}<a className="underline" href={officialLink(u)} target="_blank" rel="noopener noreferrer">공식 가격표{sources.length > 1 ? ` ${k + 1}` : ''}</a><SourceCheckBadge urls={[u]} failed={failed} /></span>)}
      </p>
    </div>
  );
}

export function NextCars({ items, from }: { items: NextCar[]; from: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="next-h" className="flex flex-col gap-3">
      <h2 id="next-h" className="text-lg font-semibold">이 차를 봤다면 다음 차</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.slice(0, 4).map((n) => (
          <NextCarLink key={`${n.to_generation_slug}-${n.edge_type}`} from={from} to={n.to_generation_slug} edge={n.edge_type} href={`/cars/${n.brand_slug}/${n.model_slug}`}>
            <CarPhoto src={imageSrc(n, 640)} alt={`${n.brand_name_ko ?? n.brand_name} ${n.model_name_ko ?? n.model_name}`} ratio="aspect-[4/3]" body={n.body_type} />
            <div className="p-3">
              <span className="rounded-full border border-[var(--cl-line)] px-2 py-0.5 text-[11px] text-[var(--cl-ink-2)]">{EDGE_KO[n.edge_type] ?? n.edge_type}</span>
              <p className="mt-1.5 text-sm font-semibold leading-snug">{n.brand_name_ko ?? n.brand_name} {n.model_name_ko ?? n.model_name}</p>
              <p className="cl-num text-xs text-[var(--cl-ink-2)]">{n.start_price ? `${wonShort(n.start_price)}원부터${n.prices_vat_not_stated ? ` · ${VAT_NOT_STATED_KO}` : ''}` : '가격 확인 전'}</p>
            </div>
          </NextCarLink>
        ))}
      </div>
    </section>
  );
}

export function HubHeader({ hub, images, srcs, next, failed = [] }: { hub: BrowseHub; images: VehicleImage[]; srcs: (string | null)[]; next: NextCar[]; failed?: readonly string[] }) {
  const name = `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name}`;
  const lo = hub.kr_trims[0]?.price ?? null, hi = hub.kr_trims.at(-1)?.price ?? null;
  const fuels = [...new Set(hub.kr_trims.map((t) => t.fuel).filter(Boolean) as string[])];
  const drives = [...new Set(hub.kr_trims.map((t) => t.drivetrain).filter(Boolean) as string[])];
  return (
    <div className="flex flex-col gap-8" data-browse-hub={hub.generation_slug}>
      <nav aria-label="경로" className="text-xs text-[var(--cl-muted)]"><a href="/discover" className="underline">구경하기</a> › <a href={`/cars/${hub.brand_slug}`} className="underline" data-brand-link>{hub.brand_name_ko ?? hub.brand_name}</a> › {hub.model_name_ko ?? hub.model_name}</nav>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7"><Gallery images={images} name={name} srcs={srcs} body={hub.body_type} failed={failed} /></div>
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-[var(--cl-muted)]">{hub.brand_name_ko ?? hub.brand_name}</p>
            <h1 className="text-3xl font-bold tracking-tight">{hub.model_name_ko ?? hub.model_name}{hub.generation_code !== '현행' ? <span className="text-xl font-normal text-[var(--cl-muted)]"> {hub.generation_code}</span> : null}</h1>
          </div>
          <p className="cl-num text-[28px] font-bold leading-none">{priceRange(lo, hi) ?? <span className="text-lg font-normal text-[var(--cl-muted)]">가격 확인 전</span>}</p>
          {priceRange(lo, hi) && hub.kr_trims.some((r) => r.vat_status === 'NOT_STATED') ? <p className="-mt-2 text-sm text-[var(--cl-muted)]" data-vat-note>공식 표시 가격 · {VAT_NOT_STATED_KO}</p> : null}
          <div className="flex flex-wrap gap-2 text-sm">
            {[hub.segment_name_ko, hub.body_type ? BODY_KO[hub.body_type] ?? hub.body_type : null, ...fuels.map((f) => FUEL_KO[f] ?? f), ...drives, hub.start_year ? `${hub.start_year}~` : null]
              .filter(Boolean).map((c) => <span key={c as string} className="rounded-full bg-white px-3 py-1 text-[var(--cl-ink-2)] ring-1 ring-[var(--cl-line)]">{c}</span>)}
          </div>
          <p className="text-sm text-[var(--cl-ink-2)]">
            {hub.has_review_intelligence
              ? <>해외·국내 리뷰 분석이 있습니다. <a href="#review-intelligence" className="font-medium underline">항목별 합의 보기</a></>
              : <>이 차종의 리뷰 분석은 준비 중입니다. 지금은 공식 가격과 사진만 보여 드립니다.</>}
          </p>
          <div className="flex flex-wrap gap-2"><SaveButton slug={hub.generation_slug} name={name} surface="VEHICLE_HUB" size="lg" /><a href="/garage" className="inline-flex h-12 items-center rounded-full border border-[var(--cl-line)] bg-white px-4 text-sm">Garage에서 비교하기</a>{hub.brand_test_drive_url ? <TestDriveLink href={hub.brand_test_drive_url} brand={hub.brand_slug} generation={hub.generation_slug} /> : null}</div>
        </div>
      </div>
      <section aria-labelledby="ladder-h" className="flex flex-col gap-3"><h2 id="ladder-h" className="text-lg font-semibold">국내 트림 · 공식 가격</h2><PriceLadder hub={hub} failed={failed} /></section>
      <SpecBlock hub={hub} failed={failed} />
      <NextCars items={next} from={hub.generation_slug} />
    </div>
  );
}
