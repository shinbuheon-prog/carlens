// /discover header proof (pattern: one promise + numbers with their basis + how it is made). Every number is a count
// of public rows at render time; nothing is estimated or ranked. Copy says what is checked by a person.
export type Proof = { cars: number; pricedTrims: number; photos: number; reviewCars: number };

const n = (v: number) => v.toLocaleString('ko-KR');

// A number shown as proof must be worth showing: tiny counts (e.g. 1 photo, 0 reviewed cars) read as "empty", so a stat
// appears only from its floor upward; the grid keeps whatever is left.
const FLOOR: Record<string, number> = { cars: 1, pricedTrims: 1, photos: 20, reviewCars: 1 };

export function DiscoverProof({ p }: { p: Proof }) {
  const all: { k: keyof Proof; v: number; label: string; note: string }[] = [
    { k: 'cars', v: p.cars, label: '공개 차종', note: '사람이 공개한 국내 판매 세대' },
    { k: 'pricedTrims', v: p.pricedTrims, label: '공식 가격 국내 트림', note: '제조사 가격표·공식 페이지 대조' },
    { k: 'photos', v: p.photos, label: '출처 확인 사진', note: '라이선스를 한 장씩 확인' },
    { k: 'reviewCars', v: p.reviewCars, label: '리뷰 분석 차종', note: '해외·국내 리뷰 항목별 합의' },
  ];
  const stats = all.filter((s) => s.v >= FLOOR[s.k]!);
  const steps = [
    { k: '01', t: '공식 가격을 대조합니다', d: '제조사·공식 수입사 가격표를 행 단위로 옮기고 확인한 날짜와 원본 링크를 남깁니다.' },
    { k: '02', t: '출처가 분명한 사진만 씁니다', d: '공개 라이선스 사진을 사람이 한 장씩 확인하고, 작성자·라이선스·출처를 사진마다 표기합니다.' },
    { k: '03', t: '리뷰를 항목별로 모읍니다', d: '여러 나라 리뷰를 승차감·정숙성 같은 항목으로 나누고, 사람이 승인한 근거만 합의에 넣습니다.' },
  ];
  return (
    <div className="mt-5 flex flex-col gap-4" data-discover-proof>
      <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--cl-line)] bg-[var(--cl-line)] ${stats.length === 4 ? 'sm:grid-cols-4' : stats.length === 3 ? 'sm:grid-cols-3' : ''}`} data-proof-stats={stats.length}>
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-0.5 bg-white p-3">
            <dt className="text-xs text-[var(--cl-muted)]">{s.label}</dt>
            <dd className="cl-num text-2xl font-bold leading-tight">{n(s.v)}</dd>
            <dd className="text-[11px] text-[var(--cl-muted)]">{s.note}</dd>
          </div>
        ))}
      </dl>
      <ol className="grid gap-3 sm:grid-cols-3" aria-label="carlens가 데이터를 만드는 방법">
        {steps.map((s) => (
          <li key={s.k} className="flex gap-3 rounded-xl border border-[var(--cl-line)] bg-white p-3">
            <span className="cl-num text-sm font-bold text-[var(--cl-muted)]">{s.k}</span>
            <span className="flex min-w-0 flex-col gap-0.5"><span className="text-sm font-semibold">{s.t}</span><span className="text-xs leading-relaxed text-[var(--cl-ink-2)]">{s.d}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}
