이전 세션 PR이 머지된 상태에서 Session 15만 실행하라.

# S15 데이터 인포그래픽 카드 (초안 2026-10-06, 사용자 승인 전)

## 배경
P3-2 영상 6편(가격·제원·사진)은 정지 프레임을 이어 붙인 수준이라 허브에 노출하지 않기로 했다(vehicle_videos.csv 비움).
외부 AI 도구(LilysAI 등)가 만든 인포그래픽 이미지를 대신 올리는 안은 D-73(AI 인포그래픽 저장소 복사 금지, 링크만)·
D-83(숫자·사실은 그림에 넣지 않고 데이터로만 그린다)·CLAUDE.md 규칙 13(구경 화면은 승인·검증 데이터만 조합)과 충돌한다.
따라서 같은 내용을 **우리 데이터로 서버에서 그리는 정적 카드**로 만든다. 이미 같은 방식이 둘 있다:
`/cars/{brand}/{model}/share-card.png`(next/og, v_browse_hub만)와 `/cars/{brand}/{model}/consensus-card.svg`(결정적 SVG).

## 목표
차종 허브마다 공식 데이터로 그린 카드 2종(가격 사다리, 공식 제원)을 이미지로 제공한다. 허브에서 보이고, 사람이 내려받아
SNS·카드뉴스에 쓸 수 있다. 숫자는 전부 공개 뷰에서 오고, 카드마다 출처·확인일·VAT 표기·"출처: carlens"가 들어간다.

## 지켜야 할 것 (변경 없음)
- D-82: 구경 화면에 카드·인포그래픽 허용. 「총점·우승차·추천 차량」은 어떤 화면에도 없다. 자동 재생·과한 모션 없음.
- D-83: 사진은 human_checked 행만, 표기 포함. AI 생성 이미지 금지. 숫자·사실은 데이터로만 그린다.
- D-90: NOT_STATED 가격에는 "VAT 표기 없음"을 반드시 붙인다. 구경 화면 규칙 그대로.
- D-93: 제원은 공식 값 그대로(변환·추정 없음). 출처·확인일이 있는 값만.
- D-73: 외부 AI 요약·인포그래픽은 저장소에 복사하지 않는다. 이 카드는 AI 생성물이 아니므로 "AI 요약" 표기를 붙이지 않는다.
- 규칙 6: 공개 라우트는 v_* 뷰만 읽는다. 규칙 10: 공개(listed) 차종만, 그 외 404 + noindex.
- 금지어(05 §금지어 + P3-2 영상 규칙): 「점수·순위·추천·베스트·인기·가성비·최저가·우열」, 「광고·딜러·연락처·구독 권유」.
- 영상 라이브러리·이미지 생성 모델은 쓰지 않는다(D-110). 폰트는 Noto Sans KR(og-fonts.ts, SIL OFL).

## 범위
1. **카드 데이터 모듈 (단일 출처)** — `apps/web/src/lib/public/card-data.ts`
   - `priceCard(hub)`: 트림을 가격 오름차순으로, 값은 백만 원(소수 1자리), 트림명은 막대 위 줄. 한 장에 최대 8개, 넘으면 두 장(`price-1`, `price-2`).
     VAT 줄(INCLUDED_STATED / NOT_STATED / 혼합), 출처 줄은 사이트별 한 줄("configure.bmw.co.kr 공식 가격 · 페이지 N개"), 가격 확인일(verified_at 최신).
   - `specCard(hub)`: 공식 제원 4~6개(전장·전폭·전고·휠베이스·「최고 출력」·복합 연비/전비·1회 충전 주행거리 중 있는 것, 트림 범위) + 연료.
     출처 줄 + 제원 확인일. 제원 확인일은 공개 뷰에 없으므로 **`v_browse_hub`에 `specs_checked_at`을 노출하는 뷰 변경(마이그레이션 1건)**을
     이 세션에 포함한다(0029 예정, 기존 뷰 교체만, 데이터 변경 없음). CSV에서 읽는 임시 경로(scripts/video)는 뷰로 바꾼다.
   - 금지어 검사 함수는 `scripts/video/scenes.ts`의 `BANNED`·`BANNED_AD`를 이 모듈로 옮기고 scripts/video가 가져다 쓴다(중복 금지).
   - 값이 없으면 카드를 만들지 않는다(가격 0개 → price 카드 없음, 제원 4개 미만 → spec 카드 없음). 추정·보간 없음.
2. **렌더 라우트** — `apps/web/src/app/cars/[brand]/[model]/cards/[card].png/route.tsx` (`card` = price | price-1 | price-2 | specs)
   - next/og `ImageResponse`, 1080×1350(4:5). `?size=og`면 1200×630.
   - 결정적: 같은 뷰 데이터 → 같은 출력. 사진 없음(데이터 카드), 차체 일러스트는 share-card와 같은 BodySilhouette만 허용.
   - listed 차종만 200, 아니면 404. 헤더 `X-Robots-Tag: noindex`, `cache-control: public, max-age=600, s-maxage=3600`(share-card와 동일).
   - 폰트 로드 실패 시 consensus-card처럼 SVG 폴백(`cards/[card].svg`)으로 답한다. 외부 요청은 Google Fonts 1회뿐.
   - 카드 하단 고정: "출처: carlens · {host}/cars/{brand}/{model}" + 출처 사이트 + 확인일. 상단: 브랜드·모델·세대.
3. **허브 노출** — `apps/web/src/components/browse/hub-cards.tsx`, `hub-view.tsx`에 섹션 "데이터 카드"
   - 가격 사다리 섹션 아래에 카드 2종 썸네일 + "원본 크기로 열기"(새 탭) + "내려받기"(download 속성). 캐러셀·자동 재생 없음.
   - 캡션: "공식 가격표·제원으로 그린 카드입니다. 출처와 확인일은 카드 안에 있습니다." 점수·비교 문구 없음.
   - `prefers-reduced-motion` 존중(전환 효과 자체를 두지 않는다).
   - 허브 메타(og:image)는 지금처럼 share-card / consensus-card를 유지한다(변경 없음).
4. **scripts/video 정리** — `scenes.ts`가 card-data 모듈을 import하도록 바꾸고, 결과가 같은지 selftest로 확인한다. 영상 파이프라인은 삭제하지 않는다(D-115 2단계 영상이 재사용).
5. **문서(세션 A와 조율)** — docs/10 §U에 "V0 데이터 카드(영상 대체)" 행 추가와 V1 행의 "허브 노출 보류" 메모, docs/00에 D-118 제안:
   `DATA_CARDS (D-118)`: 차종 허브 데이터 카드는 서버가 공개 뷰로만 그린다. 외부 AI 인포그래픽은 D-73대로 링크만. 카드 크기 1080×1350(+OG 1200×630).

## 하지 않는 것
- 외부 AI 도구(LilysAI 등)의 이미지·요약 본문 삽입. 링크를 걸더라도 이 세션 범위 밖(D-73 경로는 별도 티켓).
- 사진 카드(갤러리가 이미 있음). 합의 카드 변경(consensus-card는 그대로).
- 「점수·순위·추천·비교 우열」 표현, 광고 슬롯, 다운로드 수 집계용 새 이벤트(아래 DECISION_NEEDED).
- 애니메이션·캐러셀·자동 재생, 영상 라이브러리, 이미지 생성 모델, 유튜브 업로드.
- 가격·제원 값의 변환·추정·보간. 데이터가 없으면 카드를 비우지 않고 아예 만들지 않는다.

## 완료 조건
- unit: card-data — 백만 원 표기(71,800,000 → "71.8백만 원"), 오름차순, 8개 초과 시 2장 분할, NOT_STATED면 "VAT 표기 없음" 줄,
  제원 4~6개 선택 규칙, 출처 사이트별 한 줄, 금지어 함수 이동 후 scripts/video selftest 그대로 통과.
- DB(pgTAP): `v_browse_hub.specs_checked_at` 노출, anon 읽기 가능, 기존 열 변경 없음.
- route: listed 차종 200(png·svg 둘 다), unlisted 404, `X-Robots-Tag: noindex`, 같은 데이터 두 번 호출 → 같은 SVG(결정성).
- E2E(SYNTHETIC 차종, 네트워크는 폰트만 허용): 허브 "데이터 카드" 섹션에 2장, 숫자가 `v_browse_hub`와 일치(트림 수·가격 범위·VAT 줄·제원 값),
  금지어 없음, 내려받기 링크의 파일명이 `{brand}-{model}-price.png` 형식, 이미지에 "출처: carlens" 포함(SVG 응답 텍스트로 확인).
- before/after 스크린샷 docs/screens/S15/(G60·W214·제네시스 G80 중 하나 이상, 합성 아님은 실데이터 PR 이후).
- `pnpm test`, `pnpm test:db`, `pnpm e2e --workers=1`, honesty guard(docs·PR 본문) 통과. docs/10 갱신. 한국어 보고.

## DECISION_NEEDED (사용자)
- `DATA_CARD_SIZES`: 1080×1350 기본 + OG 1200×630으로 할지, 1080×1920(세로 숏폼용)도 둘지.
- `DATA_CARD_EVENTS`: 카드 열기·내려받기를 이벤트(예: `DATA_CARD_OPEN`, payload.kind)로 셀지. 이벤트 이름 추가는 enums + DB check 변경이므로 이 세션에 넣을지 분리할지.
- `DATA_CARD_PHOTO`: D-83 확인 사진이 있는 차종에 한해 사진 카드(작성자·라이선스 표기)를 3번째로 둘지. 기본안은 "두지 않음".

## 참고 코드
- `apps/web/src/app/cars/[brand]/[model]/share-card.png/route.tsx` — next/og 템플릿, 폰트, 헤더, 404 처리
- `apps/web/src/lib/public/consensus-card.ts` + `consensus-card.svg/route.ts` — 결정적 SVG, noindex
- `apps/web/src/components/browse/hub-header.tsx` — 가격 사다리(백만 원 아님, 원 단위)와 VAT 문구
- `scripts/video/scenes.ts` — 장면 구성(백만 원 막대, VAT 줄, 출처 사이트별 한 줄, 제원 4~6개, 금지어 검사)의 현재 구현
- `apps/web/src/lib/public/og-fonts.ts` — Noto Sans KR 로드
