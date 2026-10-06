// /partners — partnership and advertising inquiries (docs/strategy/monetization_reverse.md). A plain page: what kinds
// of work are open, the rules that never change for a partner, and one contact address (PARTNER_CONTACT_EMAIL, server
// env). No form and no personal data collected here (CLAUDE.md: no PII collection); the visitor writes from their own
// mail. Ad placement and pricing are not decided (DECISION_NEEDED: AD_PLACEMENT_POLICY), so nothing is priced here.
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';
import { anonClient } from '@/lib/public/data';
import { discoverCards } from '@/lib/public/browse';
import { pageMetadata } from '@/lib/public/route-meta';
import { PartnerEmail } from './copy-email';
import { AdSlot } from '@/components/browse/ad-slot';
import { adSlots } from '@/lib/public/ads';

export const revalidate = 3600;
export const metadata: Metadata = pageMetadata('제휴·광고 문의', '수입사·브랜드, 자동차 미디어와 함께할 수 있는 일과 carlens가 지키는 원칙, 문의 방법을 안내합니다.', '/partners', false);

const WORK: [string, string][] = [
  ['수입사·브랜드 캠페인', '신차 출시나 시승 행사를 구경하기 화면에서 알리는 협업입니다. 광고 영역은 "광고"로 표시하고 차종 정보·리뷰 분석과 분리합니다.'],
  ['공식 시승 연결', '차종 페이지의 "공식 홈페이지에서 시승 신청" 링크는 지금도 무료로 제공합니다. 링크 주소 변경이나 시승 행사 안내를 받습니다.'],
  ['보도자료·사진 제공', '보도용 사진의 사용 조건을 알려 주시면 출처를 표기해 차종 페이지에 씁니다. 공식 가격표·제원 변경 소식도 받습니다.'],
  ['자동차 미디어·리뷰어', '리뷰를 출처와 함께 인용하고 원문 링크로 연결합니다. 인용 방식에 대한 의견이나 협업 제안을 받습니다.'],
];
// D-104 / D-99: fixed terms in words, no amounts; legal-safe operation wording per D-107 LEGAL_SAFE_OPERATION
const DEALER_AD_TERMS = [
  '요금은 기간별 고정 요금입니다. 클릭 수·문의 수에 따라 달라지지 않으며, 금액은 메일로 안내합니다.',
  '순서·노출 위치·"추천"·"베스트" 같은 표시는 팔지 않습니다. 딜러 채널은 브랜드 이름순, 같은 브랜드 안에서는 계약 시작일순입니다.',
  '모든 광고에는 같은 자리에 "광고"를 표시하며, 리뷰 합의·근거·비교 표·차량 리포트에는 광고가 들어가지 않습니다.',
  '광고는 계약 기간이 끝나면 자동으로 내려갑니다. 사실과 다른 내용, 다른 차량을 깎아내리는 표현, 연락처·개인정보를 모으는 링크가 확인되면 즉시 게재를 중단합니다.',
  "이 광고는 표시광고법 등 관련 법령에 맞게 '광고' 표기와 광고주 출처를 명시하고, 효능·우열을 단정하는 표현을 쓰지 않습니다. 법령·지침이 바뀌거나 문제가 확인되면 게재 방식이 바뀌거나 중단될 수 있으며, 그 경우 남은 기간을 정산합니다.",
];
const RULES = [
  '차량 사이에 점수·순위를 매기지 않으며, 광고로도 순위나 "이 차를 사세요" 같은 표시를 팔지 않습니다.',
  '리뷰 합의, 근거, 비교 표는 광고·협찬과 관계없이 같은 규칙으로 만듭니다.',
  '광고와 유료 관계가 있는 링크에는 같은 자리에 "광고"를 표시합니다.',
  '방문자 정보는 익명 집계로만 다루며, 개인을 알아볼 수 있는 정보를 넘기지 않습니다.',
];

export default async function PartnersPage() {
  const email = process.env.PARTNER_CONTACT_EMAIL?.trim() || null;
  const db = anonClient();
  const [cards, ads] = await Promise.all([discoverCards(db).catch(() => []), adSlots(db, 'partners')]);
  const brands = new Set(cards.map((c) => c.brand_slug)).size;
  const trims = cards.reduce((n, c) => n + (c.priced_trim_count ?? 0), 0);
  return (
    <BrowseFrame current="partners">
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10" data-partners>
        <header className="flex flex-col gap-3">
          <p className="text-sm text-[var(--cl-muted)]">제휴·광고 문의</p>
          <h1 className="text-3xl font-bold tracking-tight">carlens와 함께하기</h1>
          <p className="text-[var(--cl-ink-2)]">carlens는 수입차를 공식 가격표와 출처를 밝힌 리뷰로 비교하는 곳입니다. 차를 고르는 사람에게 도움이 되는 범위에서 수입사·브랜드, 자동차 미디어와 협업합니다.</p>
          <p className="text-sm text-[var(--cl-ink-2)]" data-site-status>현재 상태: 구경·공식 가격·사진은 운영 중, 후기 합의는 준비 중</p>
          {cards.length ? <p className="cl-num text-sm text-[var(--cl-muted)]">지금 공개된 정보: {brands}개 브랜드 · {cards.length}개 차종 · 국내 트림 {trims}개 공식 가격</p> : null}
        </header>

        <section aria-labelledby="work-h" className="flex flex-col gap-3">
          <h2 id="work-h" className="text-lg font-semibold">함께할 수 있는 일</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            {WORK.map(([k, v]) => <div key={k} className="rounded-xl border border-[var(--cl-line)] bg-white p-4"><dt className="font-semibold">{k}</dt><dd className="mt-1 text-sm text-[var(--cl-ink-2)]">{v}</dd></div>)}
          </dl>
        </section>

        <section aria-labelledby="dealer-ads-h" className="flex flex-col gap-3 rounded-2xl border border-[var(--cl-line)] bg-white p-5" data-dealer-ads-guide>
          <h2 id="dealer-ads-h" className="text-lg font-semibold">딜러·튜닝샵 광고 안내</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[var(--cl-ink-2)]">
            {DEALER_AD_TERMS.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <p className="text-sm"><a href="/partners/dealers" className="underline" data-dealers-link>지금 게재 중인 공식 딜러 채널 보기 (광고)</a></p>
        </section>

        <section aria-labelledby="rules-h" className="flex flex-col gap-3">
          <h2 id="rules-h" className="text-lg font-semibold">협업해도 바뀌지 않는 것</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[var(--cl-ink-2)]" data-partner-rules>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>

        <section aria-labelledby="contact-h" className="flex flex-col gap-3 rounded-2xl border border-[var(--cl-line)] bg-white p-5">
          <h2 id="contact-h" className="text-lg font-semibold">문의하기</h2>
          <p className="text-sm text-[var(--cl-ink-2)]">회사·브랜드 이름, 협업하고 싶은 내용, 일정을 적어 메일로 보내 주세요. 이 페이지는 입력 양식을 두지 않으며 개인정보를 따로 모으지 않습니다.</p>
          {email ? <PartnerEmail email={email} /> : <p className="text-sm text-[var(--cl-muted)]" data-partner-email-pending>문의 메일 주소를 준비하고 있습니다.</p>}
        </section>

        <AdSlot slots={ads} scope="partners" />
      </main>
    </BrowseFrame>
  );
}
