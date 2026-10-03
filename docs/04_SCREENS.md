# 04_SCREENS — 공개·관리자 화면 명세

원칙: 공개 화면은 "자동차 기사 목록"이 아니라 비교 데이터 제품이다. 첫 화면이 "두 차에서 전 세계 리뷰어가 어디에 동의하고 어디에서 갈리는가"에 바로 답해야 한다. V1 UI 우선순위는 축별 긍/중/부 바 > 이견 등급 > KR 적용 배지 > 소스 수 > verified_at 순이며, 이 다섯 가지가 보이면 완성이다. 애니메이션·카드형 매거진 레이아웃·차량 이미지는 금지.

## 1. 공개 화면 (P0)

### `/compare/{a}-vs-{b}` — V1 핵심
| 영역 | 내용 | 데이터 |
|---|---|---|
| Header | 두 generation 이름·코드, "해외·국내 리뷰 N편 분석, 마지막 검증 YYYY-MM-DD" | v_compare, v_vehicle_hub |
| Weight panel | 7축 슬라이더(1~5, 기본 3). 변경 시 축 정렬만 변경, URL query 반영, WEIGHT_CHANGE 이벤트 | 클라이언트 상태 |
| Dimension rows | 축마다 두 차의 긍/중/부 수평 바(절대 수), review_count, 이견 등급+지수, KR 적용 배지(전체/일부/해외 전용), 데이터 부족 표시(vote<3) | v_compare |
| Scope toggle | GLOBAL ↔ KR_APPLICABLE | |
| Disagreement list | 이견 등급 "의견 갈림"인 축 상위 3개와 한 줄 설명(claim 기반) | v_consensus_latest, v_claim_public |
| KR delta box | SAME 아닌 리뷰를 사용했으면 "리뷰 차량 vs 한국 판매 트림" 차이 표 | trim_mappings |
| Evidence drawer | 축 클릭 → claim 목록(paraphrase, 리뷰어·매체·국가·리뷰 트림·locator·원본 링크). CLAIM_CLICK, SOURCE_CLICK 이벤트 | v_claim_public |
| Footer | "N개 출처를 AI가 구조화하고 운영자가 검수했습니다" 고지, 방법론 링크 | 정적 |
| 금지 | 총점, 승자, 추천 문구, 별점, 차량 사진 | |

### `/cars/{brand}/{model}` — Vehicle Hub
| 영역 | 내용 |
|---|---|
| Header | 모델명, 현재 세대 코드, 한국 출시일 |
| KR trims | 트림명·파워트레인·구동·현재 가격(valid_from)·verified_at·공식 출처 링크. 30일 초과 시 "확인 필요" 배지 |
| Consensus summary | 10축 중 vote≥3인 축의 긍/중/부 바(KR_APPLICABLE 기준), 가장 일치한 축·가장 갈린 축 |
| Strengths / Weaknesses | 긍정·부정 비율 상위 3축, 각 축에 대표 claim 1개 + 출처 |
| Competitors | 같은 segment의 다른 generation으로 가는 compare 링크 |
| Links | global-reviews 페이지 |

### `/cars/{brand}/{model}/global-reviews`
| 영역 | 내용 |
|---|---|
| Scope toggle | GLOBAL / KR_APPLICABLE |
| Per-dimension | 14축 전부(KR 축은 데이터 있을 때만), 바·이견 등급·review_count |
| Reviewer table | 리뷰어·매체·국가·리뷰 트림·매핑 equivalence·원본 링크(출처 클릭 이벤트) |
| Disagreements | 축별 이견과 "트림 차이로 설명되는 이견" 분리 표시 |
| Evidence drawer | 동일 |

### Phase 2 구경 화면 (00 D-80~D-85)

| 화면 | 내용 |
|---|---|
| `/discover` | "오늘은 어떤 차를 구경할까요?" 브랜드·차급·가격대 필터, 차종 카드(사진·이름·시작 가격·TIER_A면 합의 1~2축 요약·TIER_B면 "리뷰 분석 준비 중"), ♡ 저장, 구경하기 |
| 차량 허브 상단 (`/cars/{brand}/{model}`) | 사진 갤러리(출처·라이선스 표기), 국내 가격 사다리(트림별 공식 가격·verified_at), 주요 제원, 다음 차(discovery_edges), ♡ 저장. TIER_A는 아래에 기존 합의 영역, TIER_B는 검증된 리뷰 링크 목록만 |
| `/garage` | 저장한 차종 목록(로그인 없음, 익명 세션), 두 대 고르면 compare로 이동(둘 다 TIER_A일 때 합의 비교, 아니면 가격·제원 나란히) |

구경 화면은 카드·사진·인포그래픽을 쓸 수 있다(CLAUDE.md 규칙 13). 리뷰 합의 영역은 V1 규칙 그대로. 총점·우승차·추천 표시는 어디에도 없다.

### 공통
- SSR/ISR. `generateMetadata`로 title/description. BreadcrumbList JSON-LD.
- PUBLISHED가 아니면 `?preview=<token>` 없이는 404, 있으면 `<meta name="robots" content="noindex">`.
- `/compare/{b}-vs-{a}` → 301 `/compare/{a}-vs-{b}` (사전순).
- 폰트·색: 리뷰 합의 영역은 Tailwind 기본 + 긍/중/부 3색만. 구경 화면은 디자인 토큰(Phase 2 S13에서 정의)을 쓴다. 다크모드 미지원(V1).

## 2. 관리자 화면 (`/admin`, P0)

로그인: Supabase Auth 이메일 매직링크. `users.app_role`이 EDITOR/ADMIN이 아니면 403.

| 화면 | 경로 | 핵심 컴포넌트 | 운영자 흐름 |
|---|---|---|---|
| Source Inbox | `/admin/sources` | 등록 폼(URL, source_type, publisher, reviewer, country, language, rights_status, ingestion_method), 목록(status 필터), 행 액션: Ingest / Extract, fetch_error 표시와 MANUAL_TEXT 입력 영역 | 등록 → rights 확인 → ingest → extract |
| Claim Review | `/admin/claims?review=` | 소스 컨텍스트(요약·리뷰 트림 후보), claim 테이블(축·극성·강도·타입·paraphrase·trim_dependent·confidence·evidence locator), 인라인 수정, 승인/거부+사유, 일괄 승인 | 리뷰당 30~60 claim 검수 |
| Vehicle Fact Check | `/admin/vehicles/{generation}` | KR 트림 목록·편집, 가격 이력 추가(valid_from/valid_to/source), verified_at 갱신 버튼, FACT claim 검증 패널(VERIFIED/CONFLICT/UNVERIFIABLE + evidence source) | 공식 자료 → 입력 → 검증 |
| Trim Mapping Desk | `/admin/mappings?review=` | 리뷰 트림 후보, KR 트림 후보(confidence), equivalence 선택, delta_notes, 14축 applicability 그리드(SAME이면 전부 APPLICABLE 기본), 확정 버튼(→ review MAPPED) | 후보 확인 → 확정 |
| Consensus Preview | `/admin/consensus/{generation}` | votes 원표(review×dimension), GLOBAL/KR 집계, 이견지수, 재계산 버튼, 이전 snapshot과 diff | 검증 → snapshot 생성 |
| Publish Queue | `/admin/publish` | 상태 보드(11 상태 컬럼), 콘텐츠 카드(page_type, generations, version, hash), 미리보기 링크(preview_token), publish-gate 리포트(실패 사유 목록), 전이 버튼, 승인 버튼(게이트 통과+REVIEW_REQUIRED일 때만 활성), 승인 이력 | DRAFT → 검증 → 승인 → 게시 |

### 관리자 공통
- 모든 쓰기 액션은 Server Action → `transition()`/Route Handler. 클라이언트에서 Supabase 테이블 직접 UPDATE 금지.
- 각 액션 후 `workflow_runs`에 actor_user_id 기록.
- 화면당 로딩·빈 상태·에러 상태 3가지만. 디자인 투입 최소.

## 3. P1 화면 (구현 금지, 참고만)
Segment Hub, Checklist, Changelog, Analytics 대시보드, Content Studio(카드뉴스·Shorts), Rights Desk 분리.
