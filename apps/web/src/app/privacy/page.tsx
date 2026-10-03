// /privacy — COOKIE_NOTICE (00 §8): one static page with the minimum notice until legal review.
import type { Metadata } from 'next';
import { siteUrl } from '@/lib/public/labels';

export const metadata: Metadata = {
  title: '개인정보·쿠키 안내 · carlens',
  description: 'carlens가 수집하는 익명 이용 기록, 쿠키, 보관 기간과 수집하지 않는 정보를 안내합니다.',
  alternates: { canonical: `${siteUrl()}/privacy` },
};

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl p-4 text-[15px] leading-7 sm:p-6">
      <h1 className="text-2xl font-bold">개인정보·쿠키 안내</h1>
      <p className="mt-4">carlens는 회원 가입이나 이메일 없이 이용할 수 있습니다. 이름, 이메일, 전화번호 같은 개인정보를 받지 않습니다.</p>
      <h2 className="mt-6 text-lg font-semibold">익명 이용 기록</h2>
      <p>페이지 열람, 중요도 조절, 근거 열기, 원문 링크 클릭을 익명으로 기록합니다. 어떤 항목이 비교에 쓰이는지 알아보고 페이지를 고치는 데만 씁니다.</p>
      <ul className="mt-2 list-disc pl-6">
        <li>쿠키 <code>cl_sid</code>: 무작위로 만든 익명 식별자. 1년 동안 유지됩니다.</li>
        <li>이용 기록 보관 기간: 13개월. 지난 기록은 지웁니다.</li>
        <li>과도한 요청을 막기 위해 IP 주소를 날짜별로 바뀌는 값과 섞어 되돌릴 수 없게 변환한 값만 2시간 동안 보관합니다. IP 주소 자체는 저장하지 않으며 이용 기록과 연결하지 않습니다.</li>
      </ul>
      <h2 className="mt-6 text-lg font-semibold">쿠키를 원하지 않으면</h2>
      <p>브라우저 설정에서 쿠키를 지우거나 막을 수 있습니다. 쿠키가 없어도 모든 페이지를 볼 수 있습니다.</p>
      <h2 className="mt-6 text-lg font-semibold">외부 링크</h2>
      <p>원문 보기와 공식 가격표 링크는 해당 사이트로 이동합니다. 이동한 사이트의 개인정보 처리는 그 사이트의 방침을 따릅니다.</p>
      <p className="mt-8 text-sm text-neutral-500">이 안내는 법률 검토 전 최소 고지이며, 바뀌면 이 페이지에 먼저 알립니다.</p>
    </main>
  );
}
