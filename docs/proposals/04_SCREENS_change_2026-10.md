# DOC_CHANGE_PROPOSAL — docs/04_SCREENS.md 개정안 (2026-10-05, P3-1)

> 04_SCREENS.md 본문은 바꾸지 않는다(CLAUDE.md). 사용자가 이 제안을 승인하면 아래 절을 04 §1 "Phase 2 구경 화면" 뒤에 옮겨 넣는다.
> 근거: 이미 운영 중인 화면(브랜드·조건·제휴, PR #62·#63·#68)과 Phase 3 결정(D-98·D-101).

## 제안 1. Phase 2 구경 화면 추가분 (이미 구현됨, 문서만 따라오게)

### `/cars/{brand}` — 브랜드 페이지 (구현: PR #62)
- 그 브랜드의 공개 세대(listed) 카드, 공개 차종 수·국내 트림 수·공식 가격 범위·리뷰 분석 차종 수.
- 공식 가격 지도: 차종별 시작~최고 가격을 같은 눈금에, **시작 가격 순(순위 아님)** 문구.
- 브랜드 공식 시승 링크(D-92). 브레드크럼 JSON-LD. sitemap 포함. 공개 차종 0이면 404.
- 하단 광고 슬롯 `brand_footer`(제안 3).

### `/discover/{theme}` — 조건 페이지 (구현: PR #63)
- 규칙은 `apps/web/src/lib/public/themes.ts` 한 곳(구경 화면의 테마 줄과 공유). 9개: electric, hybrid, suv-under-100m, over-150m, sedan, suv, under-70m, 70m-to-100m, electric-suv.
- 조건 문구 그대로 표시, 공식 시작 가격 순 + "순위가 아닙니다". 다른 조건 링크.
- 최소 3대 미만이면 noindex·sitemap 제외. 광고 슬롯 없음.

### `/partners` — 제휴·광고 문의 (구현: PR #68)
- 함께할 수 있는 일, 협업해도 바뀌지 않는 원칙(D-98·D-99), 공개 정보 규모, 문의 메일(PARTNER_CONTACT_EMAIL).
- 입력 양식·개인정보 수집 없음. 모든 구경 화면 하단 링크, sitemap 포함.
- 광고 슬롯 `partners` 허용(제안 3).

## 제안 2. `/partners/dealers` — 공식 딜러 채널 (신규, D-101)
- 브랜드별 섹션(브랜드 가나다), 섹션 안은 contract_start 순.
- 카드: 딜러 이름, 채널 링크(새 탭·rel noopener), **"광고" 표기**, 계약 기간. 사진·평점·순위·"추천" 없음.
- 데이터: `v_dealer_channels`(listed_at 있고 오늘이 계약 기간 안인 행만).
- 양식·연락처 수집·견적 요청 없음. 비어 있으면 "등록된 딜러 채널이 없습니다".
- /partners에서 링크. 차종 허브·비교·리포트에서는 링크하지 않는다(D-98).

## 제안 3. 광고 슬롯 (신규, D-98)
| slot_key 예 | page_scope | 위치 |
|---|---|---|
| hub-footer-1 | `hub_footer` | 차종 허브 맨 아래(다음 차 뒤, 리뷰 분석 섹션 밖) |
| brand-footer-1 | `brand_footer` | 브랜드 페이지 맨 아래(차종 카드 뒤) |
| partners-1 | `partners` | /partners·/partners/dealers |
- 공통: "광고" 표기 고정, 이미지(creative_url)와 링크, 데이터 없으면 렌더하지 않음(빈 자리 없음), 애니메이션 없음, prefers-reduced-motion 존중.
- 금지 위치: 리뷰 합의 섹션, 근거 서랍, `/compare/*`, `/cars/*/report`, 체크리스트, 가격·제원 표 안(E2E 방화벽 테스트).

## 제안 4. 관리 화면
- 이번 단계는 광고·딜러 행을 시드 또는 SQL로 넣는다(관리 화면은 다음 단계 제안). 공개(listed_at)는 사람이 넣는다.
