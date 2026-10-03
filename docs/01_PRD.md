# 01_PRD — 제품 정의와 V1 범위

## 1. 한 문장 정의

수입 프리미엄 차량을 2~3개 후보 사이에서 비교하는 한국 구매 예정자가, 흩어지고 충돌하는 국내외 리뷰를 직접 수십 편 소비하지 않고도, 한국 판매 트림에 실제로 적용 가능한 평가가 무엇이며 리뷰어들이 어디에서 합의하고 갈리는지를 원출처와 함께 확인할 수 있게 하는 차량 Review Intelligence 비교 서비스.

이 제품은 자동차 블로그 생성기가 아니다. 핵심 자산은 `source → review → atomic claim → evidence → generation → KR trim mapping → review vote → consensus snapshot`으로 이어지는 provenance 그래프이며, 공개 페이지는 그 데이터의 렌더링이다.

## 2. 고객·문제·솔루션

| 항목 | 정의 |
|---|---|
| Target Customer | 한국에서 수입 프리미엄 세단(V1: 5 Series G60, E-Class W214)을 최종 비교 중인 구매 예정자. 계약 1~3개월 전, 검색 활동 활발 |
| Problem | 국내 콘텐츠는 협찬·편향·광고 리드 목적이 섞여 신뢰가 낮고, 해외 리뷰는 트림·파워트레인·옵션이 한국 사양과 달라 직접 적용할 수 없으며, 같은 기준으로 경쟁차를 나란히 볼 곳이 없다 |
| Solution | 시장·세대·트림을 태깅한 atomic claim + 원출처 근거 + 한국 트림 매핑 + deterministic consensus를 하나의 비교 UI로 제공 |
| Core Value | "무엇에 대부분 동의하는지, 어디에서 갈리는지, 그 평가가 한국에서 사는 차에도 적용되는지"를 출처와 함께 짧은 시간 안에 확인 |
| 하지 않는 것 | "최고의 차" 추천, 총점, 승자 표시. 사용자 가중치는 정렬·강조에만 사용 |

### Phase 2 고객 확장 (00 D-80~D-82, 2026-10-03)

| 항목 | 정의 |
|---|---|
| 추가 고객 | 당장 살 계획은 없지만 차를 계속 구경하고 상상하는 사람(구경형). 구매 예정자는 그대로 핵심 고객이다 |
| 흐름 | Discover → 차량 허브 → ♡ 저장 → 다음 차 → Dream Garage → Compare → 리뷰 근거. 구매 의도가 높아지면 리뷰 합의로 내려간다 |
| 깊이 | TIER_A(리뷰 합의) / TIER_B(구경: 공식 트림·가격·제원·권리 확인 사진·검증된 리뷰 링크, 합의·점수 없음) |
| 하지 않는 것 | 총점·우승차·추천 차량, LLM 추천, 계정·공유 Garage |

## 3. V1 핵심 가설 3개

| 가설 | 검증 방법 | 성공 신호 |
|---|---|---|
| 데이터 가설 | 동일 세대 리뷰를 atomic claim으로 추출하고 한국 트림에 안전하게 매핑할 수 있다 | 트림 매핑 100%, FACT 검증률 ≥70%(14일) |
| 제품 가설 | 사용자가 가격표보다 consensus·비교 기능을 실제로 쓴다 | WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK 이벤트 발생 |
| 운영 가설 | 사람 검수 시간을 단계적으로 줄일 수 있다 | 차량당 사람 시간 14일 ≤4h → 30일 ≤2h → 90일 ≤1h |

## 4. 범위

### P0 (14일, 반드시)

| 기능 | 완료 조건 |
|---|---|
| Brand/Vehicle/Generation/Market/Trim taxonomy | G60/W214와 KR/US/UK/DE 트림 표현 |
| Source Inbox | URL·유형·매체·국가·언어·rights·ingestion_method 등록 |
| Ingestion (ARTICLE / MANUAL_NOTE / MANUAL_TEXT) | ARTICLE은 fetch→정제→비공개 저장, 실패 시 MANUAL_TEXT 안내 |
| Structured Claim Extractor | Zod `ExtractorOutput` 통과 claim 생성, evidence locator 포함 |
| Claim Human Review | 축·극성·타입·문구·근거·trim_dependent 수정/승인/거부, 사유 저장 |
| FACT Verification | 공식 자료 대조 결과(VERIFIED/CONFLICT/UNVERIFIABLE) 기록 |
| Trim Mapping Desk | 해외 리뷰 트림↔KR 트림 매핑, equivalence, 14축 applicability |
| Consensus | `review_dimension_votes` 뷰 → `packages/consensus` → `consensus_snapshots` |
| Vehicle Hub / Global Reviews / Compare | SSR/ISR, 승인 데이터만, 가중치 슬라이더 7축 |
| Evidence drawer | claim → paraphrase·리뷰어·시장·리뷰 트림·locator·원본 링크 |
| Approval / State Machine | HUMAN만 APPROVED, `check_publish_gate` 통과 시에만 PUBLISHED |
| Writer + citation 검증 | 미인용 문장 저장 거부, 1인칭 시승 표현 lint |
| Analytics | VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK |
| Preview / Publish | preview_token, noindex, sitemap 제외, ISR revalidate |

### P1 (30일)
A6(C9)·ES·G80 추가, n8n 소스 발견, 카드뉴스·Shorts 템플릿 렌더러, Refresher(가격·신규 claim 변경 감지), 관리자 Analytics 화면, YouTube API 업로드(OAuth 검증 후), Segment Hub, Checklist/Changelog 페이지.

### P2 (90일)
시계열 consensus, reviewer reliability, 두 번째 세그먼트, B2B 수작업 export, 유료 리포트, Data API 설계.

### Phase 2 (00 D-80~D-87, docs/10 §O)
카탈로그 약 55개 모델 라인(TIER_B), TIER_A 확장 10개(D-87), /discover·차량 허브 상단 시각화·다음 차·Dream Garage, Discovery 이벤트와 지표.

### 명시적 제외 (V1)
티스토리, 네이버 자동 로그인/RPA 게시, Instagram 자동 게시, Remotion, B2B SaaS, 결제, Data API 판매, 뉴스레터 개인정보 수집, 보험·리스 리드 직접 수집, "최고의 차" 총점, 타인 YouTube 영상·음원·프레임 재사용, YouTube 다운로드·자막 스크래핑, 무제한 크롤링, 원출처 대체용 긴 원문 공개 저장.

## 5. KPI (14 / 30 / 90일)

| KPI | 14일 | 30일 | 90일 | 측정 |
|---|---|---|---|---|
| 대상 세대 | G60 + W214 완료 | 프리미엄 세단 5종 | 2개 세그먼트 | generations |
| 차량당 독립 소스 / 국가 | ≥8 / ≥2 | ≥12 / ≥3 | ≥15 / ≥3 | sources, reviews |
| 트림 매핑 완료율 | 100% | 100% | 100% | trim_mappings |
| 검증된 FACT 비율 | ≥70% | ≥80% | ≥85% | claim_verifications |
| claim 수정·거부율 | ≤30% | ≤20% | ≤10% | claims, workflow_runs |
| 차량 1대당 사람 시간 | ≤4h | ≤2h | ≤1h | workflow_runs |
| 가중치 조작률 | 발생 | 기준선 확정 | 기준선 이상 | WEIGHT_CHANGE / 세션 |
| claim·source 클릭 | 발생 | 기준선 | 증가 | CLAIM_CLICK, SOURCE_CLICK |
| 비교 페이지 재방문 | 추적 시작 | 존재 확인 | 재방문 세션 존재 | analytics_events |
| 검색 유입 | 색인 확인 | 추세 관찰 | 4주 연속 증가 | Search Console, 서치어드바이저 |
| Discovery: SAVE rate · NEXT_CAR rate · 세션당 차종 수 · Garage 재방문 (Phase 2) | 이벤트 정확히 기록 | 기준선 확정 | 기준선 이상 | analytics_events (SAVE, NEXT_CAR_CLICK, DISCOVER_VIEW, GARAGE_VIEW) |
| B2B 지불의사 | — | 5명 인터뷰, ≥2명 구체적 | — | interview log |
| 유료 고객 | — | — | ≥1 (수작업 파일럿 또는 리포트) | 계약 |

## 6. Go / Pivot / No-Go

| 시점 | Go | Pivot | No-Go |
|---|---|---|---|
| 14일 | E2E 1회 완주, 수정률 ≤30%, 두 차량 매핑 가능, 외부 사용자 상호작용 발생 | 수정률 30~50%: extractor/schema 개선 후 7일 연장 | 수정률 >50% 또는 리뷰 절반 이상 매핑 불가 |
| 30일 | 세그먼트 5종, 사람시간 ≤2h, 비교 기능 사용, B2B 2/5 지불의사 | 사용은 있고 지불의사 없음→B2C 집중. 반대→B2B 데이터 실험 | 도구 사용·지불의사·시간 감소 모두 없음 |
| 90일 | 검색 유입 4주 연속 증가, 재방문 비교 세션, 유료 ≥1, 사람시간 ≤1h | 트래픽만 있으면 B2C 연장. 돈만 내면 B2B 리포트 중심 | 유입 정체 + 유료 0 + 가격표만 소비 |

No-Go에서도 claim 데이터셋은 보존한다.

## 7. V1 수용 테스트 체크리스트

### 데이터 무결성 (자동)
- [ ] anon은 `v_*` 뷰 외 어떤 테이블도 SELECT할 수 없다
- [ ] SERVICE_AGENT actor로 `transition(…,'APPROVED')` 호출은 예외를 던진다
- [ ] 승인 후 content body가 바뀌면 PUBLISHED 전이가 해시 불일치로 실패한다
- [ ] evidence 없는 claim은 APPROVED로 전이할 수 없다
- [ ] 같은 votes 입력에서 두 번 계산한 snapshot이 동일하다
- [ ] 한 review의 같은 축 긍정 claim 3개가 있어도 vote는 1개다
- [ ] NOT_APPLICABLE 축 vote는 KR_APPLICABLE snapshot에 포함되지 않는다
- [ ] Writer 출력에 claim_ids/trim_ids 없는 문장이 있으면 저장이 거부된다
- [ ] 빌드 산출물(client bundle)에 service role 키 문자열이 없다
- [ ] content_claims의 claim 하나에서 evidence를 삭제하면 `check_publish_gate()`가 false를 반환하고 PUBLISHED 전이가 실패한다
- [ ] 소스 하나에 대한 에이전트 호출이 MAX_AGENT_CALLS_PER_SOURCE를 넘으면 중단되고 NEEDS_HUMAN이 된다

### 제품 동작 (자동 E2E)
- [ ] 픽스처 → 추출 → 승인 → 매핑 → 재계산 → 초안 → 승인 → PUBLISHED → 공개 URL 200
- [ ] 가중치 변경 시 축 순서만 바뀌고 총점·승자 표시가 없다
- [ ] `/compare/w214-vs-g60` 접근 시 `/compare/g60-vs-w214`로 301
- [ ] PUBLISHED 아닌 콘텐츠는 preview_token 없이 404, 있으면 noindex 헤더
- [ ] 가중치 변경·claim 클릭·소스 클릭이 analytics_events에 각 1행씩 기록
- [ ] claim drawer에 원문 본문이 노출되지 않고 locator와 링크만 보인다
- [ ] 공개 Compare 페이지에 차량 이미지가 없다

### 실제 데이터 (사람)
- [ ] G60, W214 각각 독립 소스 8개 이상, 국가 2개 이상
- [ ] 모든 리뷰가 MAPPED, NEEDS_HUMAN 잔여 0
- [ ] FACT claim 중 VERIFIED 70% 이상, CONFLICT는 공개 제외 확인
- [ ] claim 수정·거부율 30% 이하
- [ ] 차량 1대당 사람 시간 4시간 이하
- [ ] 외부 세션에서 WEIGHT_CHANGE 또는 CLAIM_CLICK 1건 이상
- [ ] Search Console·서치어드바이저에 사이트맵 제출, compare 페이지 색인 요청
