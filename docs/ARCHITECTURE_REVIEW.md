# carlens 아키텍처 검수 자료 (2026-10-05 기준)

> 목적: Cowork 세션에서 지금까지 구현한 내용과 전체 아키텍처를 검수하기 위한 한 장짜리 최신 문서.
> 기준 커밋: master `2482572`(PR #70 머지) + 머지 대기 PR #71. 운영 주소: https://carlens-pi.vercel.app
>
> 이 문서는 요약이다. 결정·요구 사항의 원본은 `docs/00~05`이고, 진행 기록은 `docs/10_IMPLEMENTATION_PLAN.md`에 있다.
> 이 문서와 원본이 다르면 원본을 따른다.

---

## 1. 한 줄 정의

carlens는 **국내에서 파는 수입차를 공식 가격표와 출처가 있는 리뷰로 비교하는 데이터 제품**이다.
- 핵심 자산은 출처를 추적하는 주장 그래프다: 소스 → 리뷰 → 원자 주장(claim) → 근거 → 국내 트림 매핑 → 결정적 합의.
- 페이지는 이 데이터를 보여 주는 화면일 뿐이다.
- 점수·순위·"추천 차량"은 어디에도 없다. 사람이 승인한 것만 공개한다.

## 2. 두 개의 층

| 층 | 대상 | 내용 | 공개 조건 |
|---|---|---|---|
| **리뷰 분석 (TIER_A, V1)** | 5시리즈 G60, E클래스 W214 + D-87의 8개 | 리뷰 claim, 항목별 합의(긍정·중립·부정), 이견 등급, 국내 적용 배지, 근거 서랍, 비교, 차량 리포트 | `check_publish_gate()` 통과: 출처 ≥8곳·2개국, 매핑 100%, FACT 검증 비율 등 + 사람 승인 |
| **구경 (TIER_B, Phase 2)** | 공개된 61개 세대(10개 브랜드) | 공식 국내 트림·가격, 공식 제원, 권리 확인 사진, 다음 차, Garage, 시승 링크 | 사람이 구경 화면에 공개(`listed_at`, D-88) + 사진은 사람 확인(D-83) |

## 3. 시스템 구성

```mermaid
flowchart LR
  subgraph Vercel["Vercel · Next.js 16 App Router (apps/web)"]
    P["공개 화면<br/>/discover · /cars · /compare · /garage · /partners"]
    A["관리 화면 /admin/*<br/>Supabase Auth + app_role"]
    API["/api/v1/* (공개·관리)"]
    AG["에이전트 src/lib/agents<br/>Anthropic API (env 모델)"]
  end
  subgraph Supabase["Supabase (Postgres · Auth · Storage)"]
    T["테이블 + RLS + transition()"]
    V["공개용 v_* 뷰"]
    G["check_publish_gate()"]
    S1["private: source-raw"]
    S2["public: vehicle-images (1600/800)"]
  end
  CONS["packages/consensus<br/>순수 TS 합의 계산"]
  SCH["packages/schemas<br/>Zod·CSV·URL·영상"]
  P -->|anon, v_* 만| V
  A -->|사용자 세션| T
  API --> T
  AG -->|workflow_runs 기록| T
  CONS --> T
  T --> V
  A --> S2
```

- **고정 스택:** pnpm 모노레포, Next.js 16(App Router, `proxy.ts`, ISR 1시간), TypeScript strict, Tailwind, Supabase, Zod, Vitest·Playwright·pgTAP, Vercel.
- **쓰지 않는 것:** Edge Functions, ORM, UI 키트.
- **키 분리:** service-role 키는 `src/lib/db/server.ts`에서만 쓴다. 공개 화면은 anon 키로 `v_*` 뷰만 읽는다.
- **원격:** Supabase 프로젝트 `sijqwazaxkfnbsshmtey`, Vercel `carlens-pi.vercel.app`. 마이그레이션은 사람이 확인한 뒤 push하고, PR은 그 다음에 머지한다.

## 4. 데이터 흐름

### 4-1. 리뷰 분석 (V1)
1. **Source Inbox** `/admin/sources`: 기사·영상 URL을 등록한다(URL 정규화·중복 차단, 영상은 oEmbed).
2. **권리 확인**: 사람이 LINK_ONLY·LICENSED·RESTRICTED 중 고르면 HUMAN 전이로 기록된다(D-31). 권리 확인 시트 `/admin/sources/rights`에서 차종별로 한꺼번에 처리할 수 있다.
3. **수집**: robots를 지키며 1회 가져온다. 실패하면 MANUAL_TEXT로 넘어가고, 크롤링은 하지 않는다. 영상은 사람이 시청 노트(타임스탬프)를 쓴다.
4. **추출**: Entity Parser → Extractor(Claude). 호출 상한·재시도·비용이 모두 `workflow_runs`에 기록되고, 실패하면 NEEDS_HUMAN이 된다.
5. **Claim 검토** `/admin/claims`: 검토 보조가 위험한 claim을 위로 올리고 원문을 하이라이트한다. 승인은 사람만 할 수 있고, 근거가 1개 이상 있어야 한다.
6. **트림 매핑** `/admin/mappings`: 코드 매처를 쓰고, confidence < 0.85이면 사람이 판단한다.
7. **합의**: `packages/consensus`가 `review_dimension_votes`를 받아 계산한다. 리뷰×항목당 1표이고 `algorithm_version`을 저장한다.
8. **콘텐츠·게시**: Writer는 문장마다 claim_ids를 붙인다 → 게시 게이트 → `approvals.entity_hash` → PUBLISHED. 미리보기는 토큰과 noindex로만 열린다.

### 4-2. 구경 (Phase 2)
1. **시드 CSV** `supabase/seed/*`: 브랜드·차종·세대·국내 트림·가격(VAT 표기, D-90)·제원(D-93)·사진 후보·다음 차·소스.
   - 원격 시드는 사용자가 직접 실행한다(service-role 키는 대화에 내지 않는다).
2. **공개** `/admin/catalog`: ADMIN이 세대별 또는 일괄로 공개한다.
3. **사진**: Commons·Flickr·Unsplash·Pexels 후보 → 사람 확인(D-83) → 번호판 처리(D-97) → 공개 버킷에 1600/800px 사본 저장(D-91).
4. **공개 화면**: `v_discover_cards`, `v_browse_hub`, `v_vehicle_images`, `v_discovery_next`.

## 5. 공개 화면 지도 (운영에서 모두 200 확인, 내부 링크 86개)

| 경로 | 내용 |
|---|---|
| `/` → `/discover` | 테마 줄, 필터(브랜드·차체·가격·연료), 휴대폰은 목록형 |
| `/discover/{theme}` | 조건 페이지 9개(전기차, 1억 이하 SUV 등). 시작 가격 순(순위 아님) |
| `/cars/{brand}` | 브랜드 페이지: 공식 가격 지도, 시승 링크 |
| `/cars/{brand}/{model}` | 차종 허브: 갤러리, 가격 사다리, 제원 블록, 다음 차, (게시된 경우) 리뷰 분석·체크리스트 |
| `/cars/{brand}/{model}/report` | 차량 리포트(D-95). 게시된 TIER_A만 |
| `/cars/{brand}/{model}/global-reviews` | 해외 리뷰 원문 링크 목록 |
| `/compare/{a}-vs-{b}` | 리뷰 합의 비교(게시된 쌍만) |
| `/garage` | 저장한 차·나란히 보기(공식 제원) |
| `/partners` | 제휴·광고 문의(carlens.partners@gmail.com, 양식 없음) |
| `/privacy`, `/sitemap.xml`(80 URL), `/robots.txt`, 공유 이미지(`share-card.png`, `consensus-card.png`) | |

관리 화면: `/admin`(sources, sources/rights, claims, mappings, consensus, vehicles, publish, catalog, catalog/review, growth).

## 6. 핵심 안전장치 (CLAUDE.md 하드 룰 대응)

| 규칙 | 구현 |
|---|---|
| APPROVED는 사람만 | `transition()`이 actor HUMAN·`auth.uid()`·app_role을 검증한다. APPROVED claim 내용은 바꿀 수 없다(트리거) |
| 근거 없는 claim은 공개 금지 | `claim_evidence` ≥1 + `check_publish_gate()` |
| 합의는 LLM이 아님 | `packages/consensus`(순수 TS) |
| 문장마다 출처 | Writer validator가 출처 없는 문장을 거부한다 |
| service-role은 서버에서만 | `src/lib/db/server.ts`, 클라이언트 번들 검사 |
| 공개는 `v_*`만 | 내부 뷰는 닫힘(pgTAP 120) |
| 에이전트 상한 | `config/agents.ts`. 소스당 6회, 재시도 2회, 비용 경고 2달러 |
| 사진 | 사람 확인 + 라이선스 표기 + 번호판 처리 전 공개 차단(D-97 안전장치) |
| 점수·순위 금지 | 금지어 검사(E2E), 화면 문구는 고정 규칙 |

## 7. 결정 로그 요약 (Phase 2 이후, D-80~D-97)

| ID | 요지 |
|---|---|
| D-80~D-82 | 카탈로그 범위, TIER_A/B, 공개 시각 요소 범위 |
| D-83 | 사진 출처: Commons(명시 라이선스)·Flickr CC·Unsplash·Pexels·OEM 보도사진(사람 확인). AI 이미지는 실루엣만 |
| D-84~D-86 | 다음 차 규칙(수동 엣지), Garage(로그인 없음, HMAC), Phase 2 배치 |
| D-87 | TIER_A 10개 차종 |
| D-88 | 구경 화면 공개는 사람이 함 |
| D-89 | 이벤트 이름 |
| D-90 | VAT 표기 없는 공식가도 "VAT 표기 없음"으로 공개 |
| D-91 | 확인된 사진을 공개 버킷에 1600/800 사본으로 저장, 번호판 블러 |
| D-92 | 브랜드 공식 시승 링크(링크만, 수수료·리드 없음) |
| D-93 | 공식 국내 제원(단위 변환 없음, 출처·확인일) |
| D-94 | 시승 체크리스트 |
| D-95 | 합의 프로필 고정 규칙 |
| D-96 | 사이트맵에 공개 허브 포함 |
| D-97 | 번호판 자동 처리 + 안전장치 + 오프라인 표시(API 비용 0, #71) |

## 8. 테스트 현황

| 층 | 범위 | 최근 결과 |
|---|---|---|
| 단위 (Vitest) | 스키마, 합의, 에이전트 단위, 이벤트, 검토 보조, 테마, 제원 요약, 사진 추천, 번호판 패딩 등 | 169 통과 |
| DB (Vitest + 로컬 Supabase) | 소스·추출·매핑·합의·게시·구경·영상 | 통과(browse 8) |
| pgTAP (`supabase/tests`) | 제약·RLS·전이·뷰·게이트·카탈로그·VAT·시승·제원·블러 | 17개 파일 |
| E2E (Playwright, 로컬 Chrome) | S03~S14, checklist, report, growth, rights-sheet | s13 10·s04·s07 등 통과. 전체 실행 시 s09에서 간헐적으로 403(로그인 메일 공유 의심) |

## 9. 운영 현황 (2026-10-05)

- 구경: 61개 세대 공개, 가격 표시 트림 219개, 제원 205개, 시승 링크 9개 브랜드
- 사진: 후보 274장 중 공개 267장, 번호판 처리는 #71 머지·시드 후 진행
- 리뷰 분석: **게시 0건, 승인 claim 0건**(가장 큰 공백)
- 제휴 창구: `/partners`, PARTNER_CONTACT_EMAIL 설정 완료
- 비용: Anthropic API 키 미설정(운영 AI 기능 미사용). 번호판은 오프라인 방식으로 비용 0

## 10. 검수 때 봐 주면 좋은 질문

1. **TIER_A 병목:** 권리 확인 → 수집 → 추출 → 검토 → 매핑 → 게시까지 사람 단계가 6개다. 순서나 묶음을 줄일 여지가 있는가?
2. **AI 비용 경계:** 추출(Extractor)은 API 비용이 필수다. Max 구독 세션에서 오프라인으로 추출하는 경로(번호판 방식처럼)를 정식으로 둘 것인가? 둔다면 `workflow_runs` 기록 규칙을 어떻게 맞출 것인가?
3. **시드 중심 운영:** 카탈로그·사진·번호판이 CSV + 사용자 실행 시드로 들어간다. 원격 반영 절차(키 취급, 실패 감지)는 충분한가?
4. **공개 화면 확장:** 브랜드·조건 페이지는 04_SCREENS에 정의되지 않은 화면이다. 문서 개정이 필요하다(DOC_CHANGE_PROPOSAL).
5. **수익화:** `docs/strategy/monetization_reverse.md`의 DECISION_NEEDED 4건(첫 모델, 광고 위치, 협찬 공개 문구, 제안 시작 트래픽 기준).
6. **E2E 안정성:** 로그인 메일 공유로 인한 간헐적 403을 계정 분리로 고칠 것인가?
7. **오래된 PR:** #38, #39(S12·S13 초안)를 정리할 것인가?

## 11. 다음 작업 (권장 순서)

| 누가 | 할 일 |
|---|---|
| 사람 | #71 머지 → 원격 시드 → `/admin/catalog/review`에서 "흐린 사본 만들고 다시 공개" → "AI 추천 대표 사진 모두 공개" |
| 사람 | `/admin/sources/rights`에서 5시리즈·E클래스 소스 권리 확인 → 수집 |
| 결정 | 추출 비용 방식(API 소액 vs 오프라인 세션), 수익화 DECISION_NEEDED |
| Claude | (결정 후) 추출 경로 구현, 04_SCREENS 개정 제안서, E2E 로그인 분리 |

## 부록: 주요 파일 위치

- 결정·요구: `docs/00_DECISIONS.md`, `01_PRD.md`, `02_DATA_MODEL.md`, `03_API_AND_AGENTS.md`, `04_SCREENS.md`, `05_GUARDRAILS.md`
- 진행: `docs/10_IMPLEMENTATION_PLAN.md`, 전략: `docs/strategy/*`, 조사: `docs/research/*`
- 마이그레이션: `supabase/migrations/0001~0023`, 시드: `supabase/seed/*.csv`, 시드 실행: `scripts/seed.ts`
- 에이전트: `apps/web/src/lib/agents/*`, 프롬프트: `prompts/*.md`(entity_parser, extractor 1.1.0, writer, plate_detector)
- 카탈로그: `apps/web/src/lib/catalog/*`(mirror, plates, photo-picks, service)
- 공개 데이터: `apps/web/src/lib/public/*`, 운영 지표: `apps/web/src/lib/ops/*`
