# 00_DECISIONS — 확정 결정값 (V1)

이 파일은 프로젝트에서 "값"의 유일한 출처다. 코드·프롬프트·테스트가 참조하는 숫자, enum, 임계값은 모두 여기서 온다.
Claude Code는 이 파일에 없는 값을 만들지 않는다. 필요한 값이 없으면 `DECISION_NEEDED: <key>`로 보고하고 멈춘다.
값을 바꾸려면 사람이 이 파일을 수정하고, Claude Code는 다음 세션에서 반영한다.

## 1. 제품·범위

| key | value | note |
|---|---|---|
| PRODUCT_CODENAME | carlens | 서비스명 미정, 코드명으로 통일 |
| V1_TARGET_GENERATIONS | BMW 5 Series G60, Mercedes-Benz E-Class W214 | 14일 범위. A6(C9)·ES·G80은 시드만 미리 입력, 30일 확장 |
| V1_TARGET_MARKET | KR | 트림 적용성 기준 시장 |
| V1_REVIEW_MARKETS | KR, US, UK, DE | 리뷰 소스 허용 시장. 추가는 이 파일 수정 |
| V1_PUBLIC_PAGE_TYPES | VEHICLE_HUB, GLOBAL_REVIEWS, COMPARE | Segment Hub·Checklist·Changelog는 P1 |
| V1_ADMIN_SCREENS | sources, claims, vehicles(fact check), mappings, consensus, publish | Analytics 화면은 P1(SQL로 대체) |

## 2. 기술 스택

| key | value | note |
|---|---|---|
| PACKAGE_MANAGER | pnpm | |
| NODE_VERSION | 20 LTS | |
| APP_FRAMEWORK | Next.js App Router, TypeScript strict, Tailwind | 단일 앱: 공개 + /admin + /api/v1 |
| DB | Supabase Postgres (+ Auth, private Storage) | Edge Functions 미사용 |
| SERVER_LOGIC | Next.js Route Handlers + Server Actions, Postgres 함수 2개(`transition`, `check_publish_gate`) + 뷰 | |
| SCHEMA_VALIDATION | Zod (`packages/schemas`) | JSON Schema 별도 관리 안 함 |
| CONSENSUS_IMPL | `packages/consensus` 순수 TypeScript. vote 정규화만 SQL 뷰 | |
| MIGRATIONS | Supabase CLI SQL migrations, 로컬 `supabase start`에서 테스트 후 push | Drizzle/Prisma 금지 |
| TESTS | Vitest(단위), Playwright(E2E 1 시나리오), Supabase CLI 로컬 DB(RLS/transition) | |
| HOSTING | Vercel(앱), Supabase Cloud(DB) | 무료 플랜 시작, 유료 전환은 트래픽 발생 후 |
| ANALYTICS | 자체 `analytics_events` + Google Search Console + 네이버 서치어드바이저 | GA4는 30일 |
| ADMIN_UI_TOOL | Next.js /admin (Claude Code 구현) | Lovable은 화면 시안용으로만, Supabase 연결 금지 |

## 3. LLM·에이전트

| key | value | note |
|---|---|---|
| LLM_PROVIDER | Anthropic API | |
| LLM_MODEL_EXTRACT | env `LLM_MODEL_EXTRACT` | 추출·매칭용 상위 모델. 코드에 하드코딩 금지 |
| LLM_MODEL_WRITE | env `LLM_MODEL_WRITE` | Writer·채널 변환용 |
| LLM_TEMPERATURE_EXTRACT | 0 | |
| MAX_RETRIES | 2 | Zod 검증 실패 기준. 초과 시 NEEDS_HUMAN |
| MAX_AGENT_CALLS_PER_SOURCE | 6 | parse 1 + extract ≤3 + match 2. 초과 시 중단 + NEEDS_HUMAN |
| MAX_INPUT_CHARS | 40000 | 초과 시 30000자 청크로 분할 추출 후 병합. 잘라내기 금지 |
| CHUNK_CHARS | 30000 | |
| MATCH_CONFIDENCE_THRESHOLD | 0.85 | 미만은 NEEDS_HUMAN. V1은 사실상 전건 사람 확인 |
| COST_ALERT_USD_PER_SOURCE | 2.00 | 소스당 workflow_runs.cost_usd 합 초과 시 관리자 경고 |
| PROMPT_VERSIONING | `prompts/<agent>.md` 상단 frontmatter `version:` 을 workflow_runs.prompt_version에 기록 | |

## 4. 컨센서스

| key | value | note |
|---|---|---|
| DIMENSIONS_GLOBAL | RIDE, HANDLING, NVH, POWERTRAIN, EFFICIENCY, INTERIOR_QUALITY, INFOTAINMENT, SECOND_ROW, CARGO, VALUE | 해외 리뷰에서 추출 |
| DIMENSIONS_KR | AS_NETWORK, RESIDUAL, PROMOTION_VOLATILITY, KR_OPTION_FIT | 국내 소스·자체 계산만. 해외 리뷰에서 추출 금지 |
| COMPARE_SLIDER_DIMENSIONS | RIDE, HANDLING, NVH, POWERTRAIN, INTERIOR_QUALITY, INFOTAINMENT, VALUE | 7축. 나머지는 "더 보기" |
| DEFAULT_WEIGHT | 3 | 범위 1~5. 정렬·강조·이벤트 기록에만 사용, 총점 계산 금지 |
| VOTE_RULE | review×dimension의 APPROVED claim 중 polarity 다수결, 동률이면 NEU | `review_dimension_votes` 뷰 |
| CONSENSUS_SCOPES | GLOBAL, KR_APPLICABLE | KR_APPLICABLE은 applicability ∈ {APPLICABLE, PARTIAL} |
| PARTIAL_WEIGHT | 없음(1표로 포함, UI에 "일부 적용" 배지) | 수치 가중 금지 |
| DISAGREEMENT_ALGORITHM | gini_v1: (1 − (p_pos² + p_neu² + p_neg²)) / (2/3) | 0~1 |
| DISAGREEMENT_GRADES | 0.00–0.33 "의견 일치", 0.34–0.66 "일부 이견", 0.67–1.00 "의견 갈림" | 숫자도 함께 표시 |
| MIN_REVIEWS_FOR_DISPLAY | 3 | dimension별 vote 3 미만이면 "데이터 부족" 표시, 바 미표시 |

## 5. 공개 게이트 (`check_publish_gate` + `config/publish-gates.ts`)

| key | value | note |
|---|---|---|
| MIN_INDEPENDENT_SOURCES | 8 | generation당 |
| MIN_COUNTRIES | 2 | |
| MIN_FACT_VERIFIED_RATIO | 0.70 | 30일부터 0.80 |
| EVIDENCE_COVERAGE | 1.00 | 공개 claim 전부 evidence ≥1 |
| MAPPING_COVERAGE | 1.00 | 공개 generation의 모든 review가 MAPPED |
| REQUIRE_KR_DELTA_SECTION | true | SAME 아닌 리뷰 사용 시 차이 박스 필수 |
| BLOCK_RIGHTS | RESTRICTED → 차단, UNKNOWN → 사람 확인 필요(승인 불가) | |
| STALE_FACT_DAYS | 30 (경고 표시), 60 (UPDATE_REQUIRED 전환) | trims.verified_at 기준 |

## 6. 권리·소스

| key | value | note |
|---|---|---|
| RIGHTS_STATUS_ENUM | UNKNOWN, LINK_ONLY, LICENSED, OWN, RESTRICTED | 공개 자산(assets)은 OWN만 |
| INGESTION_METHODS | ARTICLE, MANUAL_NOTE, MANUAL_TEXT | VIDEO 다운로드·자막 스크래핑 없음 |
| ARTICLE_FETCH_RULES | robots.txt 준수, 1 URL 1회, User-Agent 명시, 실패 시 사유 기록 후 MANUAL_TEXT 안내 | |
| RAW_TEXT_STORAGE | 비공개 Storage 버킷 `source-raw`, retention 90일, 공개 코드 경로 import 금지(lint) | 검수용만 |
| ORIGINAL_EXCERPT_MAX_CHARS | 200 | claims.original_excerpt. 검수용. 공개 금지 |
| PUBLIC_QUOTE_POLICY | 공개 본문은 paraphrase_ko만. 원문 직접 인용 없음 | |
| IMAGES_V1 | 공개 페이지 차량 사진 없음. 자체 차트·배지·타이포만 | |

## 7. 역할·인증

| key | value | note |
|---|---|---|
| APP_ROLES | ADMIN, EDITOR, SERVICE_AGENT | REVIEWER/PUBLISHER는 ADMIN에 포함 |
| ADMIN_AUTH | Supabase Auth 이메일 매직링크, `users.app_role` | |
| HUMAN_APPROVAL | APPROVED 전이는 actor HUMAN + approvals(entity_hash 일치) 필수 | |
| SERVICE_ROLE_USAGE | 서버 전용 `src/lib/db/server.ts`. 전이는 `transition()` 호출만 | |

## 8. 분석·개인정보

| key | value | note |
|---|---|---|
| SESSION_ID | 익명 UUID 쿠키, 1년 | PII 없음 |
| EVENTS | VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK | |
| EVENT_RETENTION_MONTHS | 13 | |
| EVENT_RATE_LIMIT | IP당 60/min, 세션당 300/시간 | |
| BOT_FILTER | UA 기반 기본 필터 + Vercel bot 헤더 | |
| COOKIE_NOTICE | 페이지 1개(`/privacy`) 정적 문구 | 법률 검토 전까지 최소 고지 |

## 9. URL·SEO

| key | value | note |
|---|---|---|
| ROUTES | `/cars/{brand}/{model}`, `/cars/{brand}/{model}/global-reviews`, `/compare/{a}-vs-{b}` | a,b = generation slug |
| COMPARE_CANONICAL | slug 사전순 정렬. 역순 접근은 301 | |
| PREVIEW | PUBLISHED 외 전부 `?preview=<token>` 필수 + noindex + sitemap 제외 | PREVIEW_TOKEN_SECRET env |
| STRUCTURED_DATA | BreadcrumbList, Organization만 | Review/별점 마크업 금지 |
| ISR_REVALIDATE | 게시·갱신 시 on-demand revalidate, fallback 1시간 | |
| SITE_URL | env `NEXT_PUBLIC_SITE_URL` (초기 Vercel 기본 도메인) | |

## 10. 환경변수 (전체 목록)

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY          # server only
ANTHROPIC_API_KEY                  # server only
LLM_MODEL_EXTRACT
LLM_MODEL_WRITE
NEXT_PUBLIC_SITE_URL
PREVIEW_TOKEN_SECRET               # server only
```

## 11. 미결(의도적으로 남김)

| 항목 | 상태 | 영향 |
|---|---|---|
| 법률 검토(인용 범위, 개인정보 처리방침) | 미결 | V1 구현 차단 없음. 보수적 기본값 적용 |
| 유료 플랜 전환 시점 | 미결 | 트래픽 발생 후 결정 |
| 서비스명·도메인 | 미결 | codename 사용 |
| 두 번째 세그먼트 | 미결 | 30일 Go 판정 후 |

## Session 0 결정 (2026-10-02)

출처: `docs/10_IMPLEMENTATION_PLAN.md` §K(DECISION_NEEDED), §L(DOC_CONFLICT). 이 절은 위 값들을 바꾸지 않고 추가만 한다.

### 확정 값

| key | value | note |
|---|---|---|
| NODE_VERSION (D-01) | 24 LTS (정정) | 사유: Node 20 EOL(2026-04-30), Vercel Node 20 새 배포 차단(2026-10-01). `.nvmrc`·`engines`는 Session 1에서 24로 고정. **§2의 NODE_VERSION(20 LTS)보다 이 행이 우선한다** |
| LINT_PHRASES (D-02) | "직접 타보니", "시승해 보면", "타봤더니", "제가 몰아본", "운전해 보니", "해외에서는 모두", "리뷰어들은 전부" | 05 §5 예시 5개 + 일반화 표현 2개. V1 확정 목록 |
| LLM_TEMPERATURE_WRITE (D-03) | 0.2 | |
| ENTITY_PARSER_OUTPUT_SCHEMA (D-04) | `prompts/entity_parser.md` 출력이 정본 | evidence 인용(≤120자)은 `workflow_runs.metrics`에만 저장 |
| DISAGREEMENT_GRADE_CODES (D-05) | AGREEMENT / SOME_DISAGREEMENT / DISAGREEMENT | 각각 "의견 일치" / "일부 이견" / "의견 갈림" |
| CLAIM_APPROVAL_RULE (D-08, C-02) | claim APPROVED = actor HUMAN + claim_evidence ≥1. transition()은 actor_user_id가 users에 있고 app_role ∈ (ADMIN, EDITOR)인지 DB에서 검사한다. approvals 행·entity_hash는 content에만 적용. EDITOR는 claim 승인 가능(03 §2). APPROVED claim은 status 변경(APPROVED→REJECTED)만 허용하고 내용 UPDATE는 트리거로 차단. 변경은 REJECTED 후 새 claim | 2026-10-02 결정(Session 2 전). D-17은 이 결정으로 해결. 테스트: actor 위조 승인 시도 실패(#2 확장), 승인된 claim 내용 UPDATE 실패, evidence 0개 승인 실패 |
| DISAGREEMENT_GRADE_BOUNDARY_RULE (D-06) | 저장된 disagreement_index를 소수 둘째 자리로 반올림(사사오입, numeric 연산)한 값에 DISAGREEMENT_GRADES 구간 적용 | 2026-10-02 결정(Session 2 전). SQL 뷰와 packages/consensus 동일 규칙 + 비교 테스트 |
| NON_ENUM_STATUS_VALUES (D-07) | vehicles {ACTIVE} / generations {ACTIVE} 기본 ACTIVE / trim_mappings {PROPOSED, CONFIRMED, REJECTED} / publications {SCHEDULED, PUBLISHED, FAILED} / workflow_runs {SUCCEEDED, FAILED, DENIED, NEEDS_HUMAN} | 2026-10-02 결정(Session 2 전). text + CHECK(C-08). 값 추가는 새 마이그레이션으로 CHECK 확장 |
| INDEPENDENT_SOURCE_DEFINITION (D-09) | generation별로, 해당 generation의 review를 가진 source 중 source_type ∈ {ARTICLE, VIDEO}, status ≠ ARCHIVED, APPROVED claim ≥1인 것의 서로 다른 lower(btrim(publisher)) 수. publisher가 NULL인 source는 제외. 국가 수는 같은 집합의 서로 다른 country_code 수 | 2026-10-02 결정(Session 2 전). COMPARE는 두 generation 각각 충족 |
| FACT_VERIFIED_RATIO_SCOPE (D-10) | generation별 (최신 claim_verifications.result = VERIFIED인 APPROVED FACT claim 수) / (APPROVED FACT claim 수). UNVERIFIABLE·CONFLICT는 분모에 포함 | 2026-10-02 결정(Session 2 전). MIN_FACT_VERIFIED_RATIO는 V1에서 0.70. '30일부터 0.80'은 자동 전환하지 않고 30일 시점에 사람이 00 수정 → 새 마이그레이션으로 app_config 갱신 + config/publish-gates.ts 동시 변경 |
| HUMAN_ACTOR_AUTH_BINDING (D-22) | actor=HUMAN이면 auth.uid() = actor_user_id 이고 users.app_role ∈ (ADMIN, EDITOR)여야 한다. actor=SERVICE_AGENT 또는 SYSTEM이면 service_role 호출일 때만 허용. 사람 전이는 서버가 로그인 사용자의 JWT 클라이언트로 호출한다(service role 클라이언트로 사람 전이 금지) | 2026-10-02 결정(Session 2 전). 테스트: role × actor 조합 4종(service_role+HUMAN 실패, authenticated+SYSTEM/SERVICE_AGENT 실패, authenticated+HUMAN+타인 id 실패, 정상 성공) |
| CLAIM_IMMUTABLE_ERROR_CODE (D-23) | 승인된 claim 내용 UPDATE 시 오류 코드 `CLAIM_IMMUTABLE` | 2026-10-02 결정(Session 2 전). HTTP 상태는 03 §1의 기존 전이 오류와 같은 계열 |
| CONTENT_BODY_SHAPE (D-24) | contents.body는 packages/schemas WriterOutput 그대로(`{sections:[{section_key,text,claim_ids,trim_ids}]}`). kr_delta 검사는 body->'sections'에 section_key='kr_delta'가 있는지로 판단 | 2026-10-02 결정(Session 2 전). 구조가 바뀌어도 이 검사는 section_key에만 의존하도록 유지 |
| GATE_EMPTY_SET_RULE (D-25) | check_publish_gate의 비율·"모두 만족" 조건에서 대상이 0개이면 실패로 처리하고 publish_gate_report에 사유 EMPTY_SET을 남긴다. 대상: FACT 검증 비율(APPROVED FACT 0개), 매핑 100%(ARCHIVED 아닌 review 0개), KR trim 최신성(active KR trim 0개), content_claims 0개 | 2026-10-02 결정(Session 2 중) |
| CLAIM_VERIFICATIONS_RLS (D-26) | claim_verifications에 EDITOR·ADMIN은 SELECT·INSERT만 허용(UPDATE·DELETE 금지, 추가 전용 이력). 검증자 컬럼은 auth.uid()와 일치해야 한다(WITH CHECK). 서버는 사용자 JWT 클라이언트로 기록(D-22와 동일 원칙) | 2026-10-02 결정(Session 2 중). 02 §7 EDITOR 목록 누락을 이 결정으로 보완 |
| TRANSITION_IMPLEMENTATION (Session 2 구현 확인) | 호출자 확인 실패 = `FORBIDDEN`, evidence 0개 claim 승인 = `VALIDATION_FAILED`, transition 성공 기록 workflow_runs.job_type = `TRANSITION`. transition() 검사 순서 = ① 호출자 확인(FORBIDDEN) → ② 비HUMAN의 APPROVED 시도(HUMAN_APPROVAL_REQUIRED, C-01) → ③ 전이표(TRANSITION_NOT_ALLOWED) → ④ evidence·approvals 검사 → ⑤ 게이트 | 2026-10-02 결정(Session 2 중). 순서를 함수 주석과 테스트에 명시 |
| LOVABLE_ROLE (D-27) | V1(14일)은 Next.js 단일 앱으로 구현하고 관리자 화면도 Claude Code가 구현한다. Lovable은 화면 시안 도구로만 쓴다(기존 ADMIN_UI_TOOL 결정 유지). 30일 게이트 통과 후 Lovable 평가 스파이크를 연다. 스파이크는 공개 비교 페이지 1개를 Lovable(TanStack Start, SSR)로 만들어 SSR 출력·메타·sitemap·JSON-LD·301·재검증(ISR 대체 가능 여부)을 확인하고, 통과 시 공개 사이트 이전 여부를 별도 결정(D-xx)으로 정한다. B2B 고객용 앱은 B2B 게이트(30일 인터뷰 5명 중 2명 이상 지불의사, 90일 유료 1건 이상) 이후 Lovable 후보로 평가한다 | 2026-10-02 결정(Session 2 후). 이 결정은 Session 3~10의 범위를 바꾸지 않는다 |
| LOVABLE_OPERATING_RULES (D-27) | Lovable은 스키마·RLS·마이그레이션을 변경하지 않는다(마이그레이션은 저장소에서만 만들고 로컬 테스트 후 push). Lovable 프로젝트는 carlens 운영 Supabase 프로젝트와 공유하지 않고, 스파이크는 로컬 또는 별도 스테이징 프로젝트에서만 한다(Lovable 문서: 프로젝트가 Supabase를 공유하면 secrets를 서로 덮어쓸 수 있음). Lovable 화면은 사용자 JWT + RLS + transition() RPC만 사용하고 service-role 키를 쓰지 않는다(D-22, D-26 유지) | 2026-10-02 결정(Session 2 후) |
| OFFICIAL_SOURCE_RECORD (D-14) | trims_kr.csv의 official_source_url로 만드는 sources 행은 source_type=OFFICIAL, ingestion_method=MANUAL_NOTE, rights_status=LINK_ONLY | 2026-10-02 결정(Session 3 전). D-09대로 독립 소스 수에서 제외 |
| ADMIN_PROVISIONING (D-16) | 매직링크 가입 후 사람이 SQL로 users 행과 app_role을 부여한다. 실제 이메일은 마이그레이션·시드·저장소에 넣지 않고, 환경변수를 읽는 로컬 스크립트로 처리한다 | 2026-10-02 결정(Session 3 전) |
| URL_HASH_RULE (D-28) | 정규화 후 sha256. 호스트 소문자, fragment 제거, 끝 슬래시 제거, 쿼리 파라미터 정렬, 추적 파라미터(utm_*, fbclid, gclid)만 제거하고 식별 파라미터(YouTube v 등)는 유지 | 2026-10-02 결정(Session 3 전). 제거 목록은 config에 둔다 |
| FETCH_POLICY (D-29) | User-Agent는 carlens-bot/0.1 + 선택적 연락처(환경변수, 개인 이메일 금지), 타임아웃 10초, 최대 본문 2MiB | 2026-10-02 결정(Session 3 전). 값은 config로 분리 |
| TEXT_SEGMENTATION (D-30) | HTML 블록 요소 단위 문단, 번호는 1부터. source_snapshots.parser_version과 함께 저장하고, 정제 방식이 바뀌면 버전을 올린다 | 2026-10-02 결정(Session 3 전). Session 4 PARAGRAPH locator의 기준 |
| SOURCE_INTAKE_FLOW (D-31) | 등록은 NEW. 사람이 rights를 확인한 뒤 전이한다. 행위자는 docs/02 전이표를 따른다. 자동 전이 없음 | 2026-10-02 결정(Session 3 전) |
| INGEST_EXECUTION_ROLE (D-32) | API가 사용자 JWT로 EDITOR를 확인한 뒤 수집은 service role(SYSTEM)로 실행한다. 요청자는 workflow_runs에 기록하되 HUMAN 행위자로 표시하지 않는다(D-22 유지). service role 클라이언트는 서버 모듈 한 곳에만 둔다 | 2026-10-02 결정(Session 3 전) |
| SEED_EMPTY_PRICE (D-33) | seed.ts는 가격이 빈 trims_kr 행도 trim은 넣고 trim_price_history 행만 건너뛰며 경고한다 | 2026-10-02 결정(Session 3 전) |
| RAW_RETENTION_ENFORCEMENT (D-34) | V1은 retention_until이 지난 source_snapshots 목록을 출력하는 수동 스크립트로 처리한다 | 2026-10-02 결정(Session 3 전). 예약 작업 없음 |
| PRICE_BASIS (D-35) | price = 제조사 공식 권장소비자가격, 원 단위 정수, currency=KRW. 옵션·등록비용·프로모션 제외. valid_from = 가격표 기준월 1일. VAT 포함 여부가 가격표에 명시된 경우에만 VAT 포함으로 기록한다. 명시가 없는 가격표(벤츠코리아 2026.09.10)는 VAT 여부 미확인으로 두고, 확인되기 전에는 trims_kr.csv에 가격을 넣지 않는다(D-33 SEED_EMPTY_PRICE에 따라 빈칸) | 2026-10-02 결정(Session 3 전). 2026-10-02 정정(병합 전): VAT 일괄 포함 → 명시된 경우에만 |
| V1_SEED_SCOPE (D-36) | V1 trims_kr 시드 = BMW 5시리즈 G60 세단 내연·PHEV 13개 트림(520i~550e) + Mercedes E-Class W214 세단 트림. i5·M5·투어링은 V1 시드 제외, 30일 확장 후보 | 2026-10-02 결정(Session 3 전). 00 V1_TARGET_GENERATIONS와 01 §2 값은 변경하지 않음 |
| TRIM_ATTRIBUTE_RULE (D-37) | trim_name = 공식 가격표 표기 그대로. powertrain_json = {"fuel":"gasoline\|diesel\|phev"} 만(제원 미기재). drivetrain: 트림명에 xDrive 또는 4MATIC이 있으면 AWD, 없으면 RWD(공식 사양 확인 전 임시, verified_at 입력 전 확인). 패키지는 trim_name에만. trim_price_history의 source_id와 verified_at은 trim과 동일 값 사용 | 2026-10-02 결정(Session 3 전). 2026-10-02 정정(병합 전): 4MATIC 추가 |

### DOC_CONFLICT 해결

C-01, C-03, C-04, C-05, C-06, C-07, C-08, C-09, C-10은 계획서 §L의 '권고 해결'을 채택한다. **구현할 때는 이 절이 docs/01~05의 해당 부분보다 우선한다.**

| ID | 채택한 해결 |
|---|---|
| C-01 | transition()은 "to_state=APPROVED이고 actor≠HUMAN"을 전이표 검사보다 먼저 확인하고 `HUMAN_APPROVAL_REQUIRED`를 던진다 |
| C-03 | publish_gate_report에서 승인 해시 항목을 따로 분리한다. 승인 버튼은 승인 항목을 뺀 나머지가 전부 통과할 때 켜고, PUBLISHED 전이는 전체 게이트로 판단한다 |
| C-04 | robots 불허 시 시스템은 fetch_error='ROBOTS_DISALLOWED'만 기록하고 UI에 "LINK_ONLY 권장"을 표시한다. rights_status 변경은 사람만 한다 |
| C-05 | KR_APPLICABLE 제외는 vote 단위로 한다. applicability가 NOT_APPLICABLE이거나 매핑이 없으면(NULL) 그 vote를 제외한다 |
| C-06 | 공개 뷰는 그대로 둔다. 미리보기는 서버가 preview_token을 검증한 뒤 같은 정의의 `v_*_preview`(service_role 전용, anon 권한 없음)를 읽는다. "공개 라우트는 v_*만"은 공개 요청에 적용한다 |
| C-07 | D-04와 같다. 03 §4의 Entity Parser 출력 표기보다 프롬프트 출력이 우선한다 |
| C-08 | V1에서 text 상태 컬럼(vehicles, generations, trim_mappings, publications, workflow_runs의 status)은 text + CHECK(허용 값)으로 둔다. "상태는 모두 enum" 원칙의 예외로 본다. 허용 값 집합은 D-07(미결) |
| C-09 | "데이터 부족" 문장은 해당 축의 claim_ids가 있을 때만 쓴다. vote가 0개인 축은 섹션을 생략한다 |
| C-10 | check_publish_gate의 MAPPED 100% 집계에서 source.status=ARCHIVED인 review는 제외한다 |
| C-13 TRANSITION_DENIAL_LOGGING | (2026-10-02 결정) transition()은 비정상 전이 시도에 예외(TRANSITION_NOT_ALLOWED, HUMAN_APPROVAL_REQUIRED, VALID_APPROVAL_NOT_FOUND, PUBLISH_GATE_FAILED, CLAIM_IMMUTABLE 등)를 던진다. 거부 기록(workflow_runs.status='DENIED')은 transition()을 호출하는 서버 래퍼가 예외를 받아 별도 트랜잭션으로 쓴다(05 §9는 이 방식으로 충족). Session 2 DB 테스트는 예외 코드만 검증하고, 래퍼의 DENIED 기록은 Session 3 태스크로 추가한다 |
| C-14 MAPPING_UNIQUENESS | (2026-10-02 결정) review_trim_id당 CONFIRMED trim_mappings는 최대 1개. partial UNIQUE(review_trim_id) WHERE status='CONFIRMED'가 02 §3.1의 UNIQUE(review_trim_id, kr_trim_id) WHERE CONFIRMED를 대체한다 |
| SEED_SCOPE (Session 3 전) | (2026-10-02 결정) scripts/seed.ts는 state_transitions·app_config·markets를 쓰지 않고, DB 값이 마이그레이션 0007(정본)과 같은지만 검사해 다르면 실패한다. 티켓 03의 해당 문구보다 계획서 §C·§F가 정본이다 |
| C-04 재확인 (Session 3 전) | (2026-10-02 결정) robots 불허 시 00 C-04대로 fetch_error 기록과 "LINK_ONLY 권장" 표시만 한다. rights_status 변경은 사람만 한다 |

### 미결 — 해당 세션 전 결정

| ID | key | 결정 필요 시점 |
|---|---|---|
| D-11 | MODEL_PRICING_USD | Session 4 전 |
| D-12 | MATCHER_PROMPT | Session 4 전 |
| D-13 | RETRY_COUNTS_TOWARD_CALL_CAP | Session 4 전 |
| D-15 | KR_SELF_MAPPING_STATUS | Session 5 전 |
| D-21 | TRIM_EXPLAINED_DISAGREEMENT_RULE | Session 6 전 |
| D-19 | PREVIEW_TOKEN_SPEC | Session 7 전 |
| D-20 | KR_BADGE_RULE | Session 7 전 |
| D-18 | RATE_LIMIT_STORE | Session 8 전 |

### V1 Session 4~8 결정 (2026-10-03, 사용자 승인: 권장안 일괄 채택)

위 "미결" 8건의 값이다. 이 절은 앞의 값을 바꾸지 않고 추가만 한다.

| key | value | note |
|---|---|---|
| MODEL_PRICING_USD (D-11) | `config/model-pricing.ts`에 모델 ID별 input/output 단가(USD per 1M tokens)를 Anthropic 공식 가격 페이지에서 옮기고 출처 URL·확인일을 함께 적는다. 표에 없는 모델 ID면 cost_usd=null로 기록하고 관리자 화면에 "단가 미등록" 경고를 낸다 | 단가 숫자는 Session 4에서 공식 페이지로 채운다. 추정값 금지 |
| MATCHER_PROMPT (D-12) | V1 Matcher는 코드만 쓴다(LLM 호출 0회). 트림명 정규화(공백·대소문자·하이픈 통일) 후 토큰 일치와 xDrive/4MATIC·연료 규칙으로 후보와 confidence를 낸다. confidence < MATCH_CONFIDENCE_THRESHOLD는 NEEDS_HUMAN | MAX_AGENT_CALLS_PER_SOURCE의 match 2회 몫은 쓰지 않는다 |
| RETRY_COUNTS_TOWARD_CALL_CAP (D-13) | 재시도도 MAX_AGENT_CALLS_PER_SOURCE에 포함한다. 본문을 CHUNK_CHARS로 나눈 청크가 3개를 넘으면 호출하지 않고 바로 NEEDS_HUMAN으로 보낸다 | 상한 초과 직전 호출은 하지 않는다 |
| KR_SELF_MAPPING_STATUS (D-15) | KR 리뷰의 SAME self-mapping은 PROPOSED로 자동 생성하고 사람이 CONFIRMED로 확정한다. review MAPPED 전이는 HUMAN만 | D-22와 일치 |
| RATE_LIMIT_STORE (D-18) | Postgres 테이블에 (일자별 솔트 + IP)의 sha256과 세션 해시, 분 단위 버킷만 저장한다. 원본 IP는 저장하지 않는다. 2시간이 지난 행은 쓰기 때마다 지운다 | 솔트는 서버 환경변수 + 날짜. analytics 테이블과 연결하지 않는다 |
| PREVIEW_TOKEN_SPEC (D-19) | 토큰 = base64url(content_id.version.exp) + "." + HMAC-SHA256(PREVIEW_TOKEN_SECRET, 같은 문자열). 만료 7일. contents.preview_token에는 발급한 토큰의 sha256만 저장해 재발급 시 이전 토큰을 무효로 한다. content version이 바뀌면 이전 토큰은 무효 | 검증은 서버에서만 |
| KR_BADGE_RULE (D-20) | 축별로 GLOBAL vote 수 = KR_APPLICABLE vote 수(>0)이면 "전체 적용", 0 < KR_APPLICABLE < GLOBAL이면 "일부 적용", KR_APPLICABLE = 0이면 "해외 전용" | C-05의 vote 단위 제외 규칙 위에서 계산 |
| TRIM_EXPLAINED_DISAGREEMENT_RULE (D-21) | 축의 GLOBAL 등급이 SOME_DISAGREEMENT 또는 DISAGREEMENT이고, vote를 매핑된 KR 트림별로 묶었을 때 vote 2개 이상인 묶음이 모두 한 입장(만장일치)이며 묶음끼리 입장이 다르면 "트림 차이로 설명되는 이견". consensus_snapshots.trim_split = [{"trim_id","pos","neu","neg"}] | 묶음이 2개 미만이면 해당 없음 |

### V1 Session 10 결정 (2026-10-03, 사용자 승인: 권장안 일괄 채택)

이 절은 앞의 값을 바꾸지 않고 추가만 한다. 번호는 E-track(D-38~D-77) 다음부터.

| key | value | note |
|---|---|---|
| HUMAN_TIME_METHOD (D-78) | 01 §6 "차량 1대당 사람 시간" = workflow_runs의 actor_type=HUMAN 행을 사람별 시간순으로 묶어, 앞 행과 15분 넘게 떨어지면 새 작업 구간으로 본다. 구간의 첫 행은 2분, 나머지 행은 앞 행과의 간격을 그 행의 시간으로 친다. 행은 entity로 세대에 배분한다(claim→review, review, source→그 review들, content→generation_ids 균등 분할). 집계 기간 기본 14일 | `scripts/report-human-time.sql`(SELECT만). V1에서 workflow_runs에 HUMAN 행이 남지 않는 작업(트림·가격 편집, FACT 검증 폼, 화면 밖 읽기)은 빠지므로 하한값이다 |
| EVENT_RETENTION_EXECUTION (D-79) | EVENT_RETENTION_MONTHS(13)는 V1에서 자동 작업 없이 사람이 월 1회 README의 DELETE 문을 실행해 지킨다 | 예약 작업(cron)은 V1 범위에 넣지 않는다(S10 "새 기능 금지") |

### Phase 2 결정 — Discovery·카탈로그 (2026-10-03, 사용자 선택: 권장안 4개)

V1(G60·W214 리뷰 합의) 위에 구경형 레이어와 차종 카탈로그를 더한다. 이 절은 앞의 V1 값을 바꾸지 않고 추가만 한다. CLAUDE.md·docs/01·02·04·05는 2026-10-03 사용자 승인으로 이 결정에 맞게 고쳤다(docs/10 §L C-17~C-20).

| key | value | note |
|---|---|---|
| CATALOG_SCOPE (D-80) | 카탈로그 대상은 사용자가 지정한 약 55개 모델 라인: BMW 3·5·7시리즈, X 라인, 전기차(i) 라인 / 벤츠 E·S클래스, SUV 라인, G클래스, 마이바흐 라인, 전기차(EQ) 라인 / 아우디 A5·A6·A7·Q5·Q7·Q8·e-tron 라인 / 랜드로버 디펜더·레인지로버·레인지로버 스포츠·디스커버리·이보크 / 렉서스 ES 300h·NX 350h·NX 450h+·RX 350·RX 450h+·RX 500h / 볼보 XC40·XC60·XC90·EX30·EX90·ES90·S90(EX60은 국내 출시 확인 후) / 테슬라 모델 Y·모델 3·사이버트럭(국내 판매 확인 후) / 포르쉐 카이엔·911·타이칸·파나메라·마칸 / 지프 랭글러 / 벤틀리 벤테이가. 세대 코드·국내 판매 여부는 공식 출처로 확인한 것만 넣는다(추정 금지) | 2026-10-03 사용자 지정. "라인"은 S11에서 모델 단위로 펼쳐 사람이 확정한다 |
| CATALOG_TIERS (D-81) | TIER_A = V1과 같은 리뷰 합의(소스 ≥8·2개국·검수·매핑·게시 게이트). TIER_B = 구경 단계: 공식 국내 트림·가격(D-35·D-66 규칙 그대로), 공식 제원 일부, 권리 확인된 사진(D-83), 검증된 리뷰 링크 목록(요약·평가 없음), "리뷰 분석 준비 중" 표시. TIER_B 화면에는 합의 막대·이견 등급·점수를 만들지 않는다. TIER_A 시작 목록은 G60·W214 + 사람이 고르는 8~10개(DECISION_NEEDED: TIER_A_LIST) | 2026-10-03 사용자 선택(2단계 운영) |
| PUBLIC_VISUAL_SCOPE (D-82) | 구경 화면(/discover, 차량 허브 상단, Dream Garage, 가격 사다리)은 사진·카드·인포그래픽 허용. 리뷰 합의 화면(compare 표, 근거 서랍, global-reviews 합의 부분)은 CLAUDE.md 규칙 13 그대로(데이터 막대·등급·배지·출처 수·verified_at). 어떤 화면에서도 총점·우승차·추천 차량은 만들지 않는다. 자동 재생 영상·과한 모션 없음(prefers-reduced-motion 존중) | 2026-10-03 사용자 선택. 리서치 보고서 DC-01·DC-02 해소안 |
| VEHICLE_IMAGE_SOURCES (D-83) | 차량 사진은 ① Wikimedia Commons의 명시적 라이선스(CC BY·CC BY-SA·CC0·PD) 파일, ② 사람이 이용 조건을 확인한 제조사 공식 미디어센터 보도사진만. 행마다 source_page_url, license, author, retrieved_at, human_checked를 저장하고 human_checked=true만 렌더링하며 화면에 출처·라이선스를 표기한다. 리뷰 매체·딜러·커뮤니티·검색 결과 이미지, 유튜브 프레임은 금지. 기존 assets(OWN 전용, 02 §3.3)와 분리된 vehicle_images 테이블에 둔다 | 2026-10-03 사용자 선택. E-track D-45·D-67 형식 재사용. 2026-10-04 사용자 결정: Commons의 "CC BY-SA 3.0 de"(독일판, 국제판 3.0과 같은 조건)도 허용 목록에 넣는다(license 값 그대로 표기) 2026-10-04 사용자 결정(권장안): ①에 Flickr의 명시적 CC·PD 사진과 Unsplash·Pexels 무료 사진(license=UNSPLASH/PEXELS, 각 사이트 사진 페이지가 출처, 유료 Unsplash+·스톡 금지)을 더한다. 공개된 사진이라도 라이선스가 명시되지 않으면 출처 표기만으로는 쓰지 않는다(저작권법 28조 인용은 갤러리 용도에 해당하지 않음). 제조사 보도사진은 트래픽 지표가 생긴 뒤 서면 허가로만(docs/outreach) 2026-10-04 사용자 결정(권장안): AI 생성 이미지·일러스트는 특정 차종 사진을 대신하지 않는다. 사진이 없을 때의 차체 실루엣(브랜드·실존 차형·로고 없음), 분위기 이미지, 아이콘·장식에만 쓰고 "일러스트"/"AI 생성 일러스트"로 표기한다. 숫자·사실은 그림에 넣지 않고 데이터로만 그린다 |
| NEXT_CAR_RULE (D-84) | "이 차를 봤다면 다음 차"는 운영자가 검수한 discovery_edges(SAME_SEGMENT·PRICE_NEIGHBOR·ASPIRATIONAL·ALTERNATIVE)를 정해진 순서로 보여 준다. LLM 추천 금지 | 리서치 보고서 권장안 |
| GARAGE_STORAGE (D-85) | Dream Garage는 로그인 없이 익명 세션(cl_sid)의 HMAC 해시로 서버에 저장한다. 원본 쿠키 값·개인정보 저장 없음. 브라우저가 테이블을 직접 쓰지 않고 Route Handler만 쓴다 | 리서치 보고서 권장안, D-18과 같은 해시 방식 |
| PHASE2_PLACEMENT (D-86) | Phase 2는 carlens 본 앱(apps/web)에 추가한다. E-track(experiments/event-1007)의 데이터(cars·trims_preview·images·discovery_edges)는 출처·human_checked를 다시 확인한 뒤 옮겨 쓸 수 있다. E-track 코드는 옮기지 않는다 | 2026-10-03 사용자 선택 |
| TIER_A_LIST (D-87) | TIER_A(리뷰 합의) 차종 = V1의 BMW 5시리즈 G60·벤츠 E클래스 W214 + BMW 3시리즈, BMW X5, 벤츠 S클래스, 벤츠 GLE, 포르쉐 카이엔, 테슬라 모델 Y, 볼보 XC60, 렉서스 ES, 레인지로버 스포츠, 랜드로버 디펜더(10개). 차종마다 국내 판매 중인 현행 세대 하나를 대상으로 하고, 세대 코드는 S12에서 공식 출처로 확인해 넣는다 | 2026-10-03 사용자 확정(권장 목록) |
| BROWSE_LISTING (D-88) | 구경 화면(/discover·허브 상단·다음 차·Garage)에 나오는 세대는 사람(ADMIN)이 generations.listed_at·listed_by로 올린 것만이다. 시드·에이전트는 올리지 않는다. 카드의 시작 가격은 확인된(verified_at) 활성 KR 트림의 현재 가격 행만 쓴다 | 2026-10-03 S11 구현 결정(권장안, 사용자 아침 확인 대상). V1의 "사람이 게시" 원칙을 구경 레이어에도 적용 |
| EVENTS (D-89) | VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK, DISCOVER_VIEW, CARD_IMPRESSION, VEHICLE_OPEN, SAVE, UNSAVE, NEXT_CAR_CLICK, GARAGE_VIEW, GARAGE_COMPARE_START | §8 EVENTS에 Phase 2 Discovery 이벤트 8개를 더한 값(0018). 같은 키의 앞 행을 대체한다 |
| VAT_STATEMENT_FOR_BROWSE_PRICES (D-90) | 한국 공식 사이트·가격표의 소비자 가격(권장소비자가격·소비자 판매가격·차량 가격)이 VAT 포함 여부 표기 없이 나오면 trim_price_history.vat_status = NOT_STATED로 기록하고 구경 화면(/discover 카드, 허브 상단, 다음 차, Garage)에만 "VAT 표기 없음" 라벨과 함께 보인다. 리뷰 분석 화면(v_vehicle_hub·v_vehicle_hub_preview, 비교·합의)은 INCLUDED_STATED 가격만 쓴다. 사전계약가, 세제 혜택·보조금 적용 후 가격, 트림명이 없는 페이지 가격은 넣지 않는다(price_observed*에만). valid_from = 페이지·가격표 기준월 1일, verified_at = 공식 페이지를 읽은 시각(Claude Code가 읽음, 사람은 /admin/catalog 공개 때 확인). VAT 포함이 명시되면 D-35 그대로 INCLUDED_STATED | 2026-10-04 사용자 결정(권장안: 공개). D-35의 "명시 없으면 넣지 않는다"를 구경 화면에 한해 대체(0020) |
| VEHICLE_IMAGE_HOSTING (D-91) | 편집자가 확인(human_checked)한 Commons 사진은 서버가 공개 버킷 vehicle-images에 1600px·800px 축소본으로 복사하고 vehicle_images.storage_path를 채운다. 화면은 storage_path가 있으면 우리 버킷에서, 없으면 Commons에서 불러온다. 출처·작성자·라이선스 표기는 행에서 그대로 하고 changes에 '축소본'을 적는다. 복사는 commons.wikimedia.org·upload.wikimedia.org만, 한 장씩, 식별 가능한 User-Agent로 한다. 확인하지 않은 사진은 복사하지 않는다 | 2026-10-04 사용자 결정(권장안). Commons 직접 링크가 짧은 시간에 몰린 요청에 429를 돌려줌(photos_commons_2026-10.md) 2026-10-04 추가(사용자 요청): 편집자가 사진 위에 번호판 영역(vehicle_images.blur_regions, 0~1 비율 사각형 최대 8개)을 그리면, 서버가 복사본을 만들 때 그 영역을 흐림 처리하고 changes에 "번호판 흐림 처리"를 덧붙인다(CC BY-SA 변경 표시). blur_regions가 있는 사진은 흐림 복사본(storage_path)이 생기기 전까지 공개 뷰에 나오지 않는다(0023) |
| TEST_DRIVE_LINK (D-92) | 차량 허브에 브랜드 공식 홈페이지(제조사·공식 수입사)의 국내 시승 신청 페이지 링크를 둔다. brands.test_drive_url은 공식 홈페이지 메뉴에서 열어 시승 페이지임을 확인한 날짜(test_drive_checked_at)와 함께 저장하고, 사람이 PR에서 링크를 확인한다. 운영 주체를 확인할 수 없는 별도 도메인(예: 아우디 audikoreaevent.co.kr)은 사람이 확인하기 전까지 넣지 않는다. carlens는 링크만 걸고 개인정보를 받지 않으며, 수수료·리드 대가를 받지 않는다. URL이 있는 모든 브랜드에 같은 버튼을 같은 자리에 둔다(중립). 클릭은 OUTBOUND_CLICK payload.kind=TEST_DRIVE로만 집계한다(익명). 리드 제휴는 별도 결정 전까지 하지 않는다(CLAUDE.md 범위 밖) | 2026-10-04 사용자 결정(권장안). 집계는 이후 브랜드 제안의 근거 데이터(docs/outreach) |
| TRIM_SPECS_KR (D-93) | 구경 허브에 국내 공식 제원을 보인다. 값은 제조사·공식 수입사의 한국 사이트·제원표·가격표 PDF에 표시된 그대로(단위 변환·추정 없음, 표시 없으면 빈칸)이고, 트림별로 trims.specs(키: packages/schemas TRIM_SPEC_KEYS), specs_source_url, specs_checked_at(출처와 대조한 시각)을 저장한다. 세 값이 모두 있어야 화면에 나온다. 크기는 트림 간 범위로, 성능·효율은 트림별 표로 보이며 순위·최고값 강조는 없다. 시드: supabase/seed/trim_specs_kr.csv | 2026-10-04 사용자 결정(권장안) |
| TEST_DRIVE_CHECKLIST (D-94) | 리뷰 분석이 공개된 허브에 '시승 전에 이런 점이 궁금한가요?' 체크리스트를 둔다. 질문 8개(승차감·정숙성·2열·적재·실내 품질·인포테인먼트·연비/전비·국내 트림 차이)를 각각 한 차원(또는 v_trim_deltas)에 대응시키고, KR_APPLICABLE 합의의 긍정·중립·부정 수와 이견 등급 문구(의견 일치: '리뷰어 대부분이 같은 평가입니다' / 일부 이견: '평가가 갈립니다. 시승 때 직접 확인해 보세요' / 의견 갈림: '리뷰어마다 크게 다릅니다. 이 항목은 꼭 시승으로 확인하세요' / 리뷰 부족: '아직 리뷰가 부족합니다'), 승인된 claim 최대 2개와 근거, 고정 문구의 '시승 때 확인'을 보인다. 차를 추천·비교·순위화하지 않는다. 문구는 apps/web/src/lib/public/labels.ts CHECKLIST | 2026-10-04 사용자 결정(권장안 A) |
| CONSENSUS_PROFILE (D-95) | 차량 리포트(/cars/{brand}/{model}/report, 리뷰 분석 공개 차종만)의 합의 프로필은 GLOBAL 합의의 이견 등급으로 정하는 고정 규칙이다: 의견 갈림(DISAGREEMENT) 항목 0개 = '평가가 한목소리', 1~2개 = '대체로 일치, 일부 갈림', 3개 이상 = '취향을 타는 차'. 리뷰 부족 항목이 절반을 넘으면 프로필을 붙이지 않는다. 차의 우열이 아니라 리뷰어 평가의 일치 정도라고 화면에 밝힌다. LLM 미사용, 함수 apps/web/src/lib/public/labels.ts consensusProfile | 2026-10-04 사용자 승인(권장안) |
| SITEMAP_BROWSE_HUBS (D-96) | sitemap에는 PUBLISHED 콘텐츠와 함께, 사람이 구경 화면에 공개한 세대(generations.listed_at, D-88)의 차량 허브 /cars/{brand}/{model}와 /discover를 넣는다. 미공개 세대·초안·미리보기·관리자·이미지 경로(합의 카드, 저장소)는 넣지 않는다. 같은 경로는 한 번만 | 2026-10-05 사용자 승인(공개 화면 점검 후 권장안). docs/10 §O S15의 'TIER_B 허브 포함(게시 상태 규칙 정의 후)'을 이 규칙으로 정의 |
| AUTO_PLATE_BLUR (D-97) | 사람이 확인한 사진을 공개용으로 복사하기 전, 블러 상자가 없는 사진은 이미지 인식 에이전트(prompts/plate_detector.md, model_env LLM_MODEL_EXTRACT)가 읽을 수 있는 번호판 위치를 찾고, 상자를 변마다 25% 키워 blur_regions로 저장한 뒤 흐린 사본만 공개한다. 성공한 감지는 사진당 한 번(찾지 못한 경우 포함)이며, 편집자가 고치거나 지운 상자가 우선한다. 실패는 다음 시도 때 다시 하고 6회 실패면 사람이 직접 그린다(NEEDS_HUMAN). 안전장치(2026-10-05 개정): 블러 상자가 있거나 성공한 감지 기록이 있는 사진만 확인(공개)할 수 있다. 감지 설정(ANTHROPIC_API_KEY·LLM_MODEL_EXTRACT)이 없으면 확인을 멈추고, 이미 공개된 미점검 사진은 검수 시트의 일괄 점검으로 처리한다. 오프라인 표시(2026-10-05, 사용자: API 비용 없이 Max 구독으로만): Claude Code 세션이 사진을 직접 보고 상자를 supabase/seed/photo_plate_regions.csv에 기록하고, 시드가 상자와 성공 기록(model_id claude-code-session, 비용 0)을 넣는다. 이렇게 처리된 사진은 API 키 없이 공개할 수 있다. 새 사진을 추가할 때도 같은 방식으로 표시한다. 모든 호출은 workflow_runs(job PLATE_DETECT, entity vehicle_image)에 남는다. 검수 시트의 '확인'은 감지 → 확인 → 복사 순서로 돌고, '번호판 자동 찾기'로 미리 볼 수 있다 | 2026-10-05 사용자 요청(번호판을 하나씩 고르지 않고 자동 블러). D-91 개정 |
| ADS_FIREWALL (D-98) | 광고는 정해진 슬롯에만 둔다: ad_slots.page_scope ∈ {hub_footer(차종 허브 하단), brand_footer(브랜드 페이지 하단), partners(/partners·/partners/dealers)}. 리뷰 합의 섹션, 근거 서랍, /compare, /cars/*/report, 체크리스트, 가격·제원 표 안에는 광고·딜러 카드를 넣지 않는다(E2E·pgTAP로 검사). 모든 광고는 같은 자리에 "광고" 표기를 붙이고, 공개는 사람이 listed_at을 넣은 것만(v_ad_slots). 광고는 데이터의 값·순서·노출 여부를 바꾸지 않는다 | 2026-10-05 사용자 승인(Phase 3 수익화 범위 확장, P3-1) |
| LEGAL_PHRASING (D-99) | 광고·제휴 문구 원칙: 표시광고법상 광고임을 알 수 있게 "광고"를 명시하고("추천"·"제휴 혜택" 같은 우회 표현 금지), 효능·우열 단정(최고·1위·가장 좋은 등) 금지, 가격은 공식 가격표 기준이라는 것과 실제 구매가가 다를 수 있음을 함께 표시, 개인정보는 수집하지 않으므로 수집 동의 문구는 두지 않는다. 문구 최종 확정은 사용자(법률 검토는 사람) | 2026-10-05 사용자 승인(P3-1). 금지어 검사는 기존 E2E 확장 |
| OFFLINE_EXTRACTION (D-100) | claim 추출은 API 대신 Claude Code 세션(Max 구독)에서 할 수 있다. 결과 JSON을 scripts/import-offline-claims.ts로 넣으며, 기존 검증(근거 ≥1, 원문 발췌가 근거 문단에서 찾아짐, 소스 권리 LINK_ONLY·LICENSED·OWN)을 통과한 것만 EXTRACTED(검수 대기)로 들어가고 workflow_runs에 model_id='offline-session', cost_usd=0, prompt_version=extractor@<버전>-offline을 남긴다. 승인은 사람만(규칙 1 그대로) | 2026-10-05 사용자 승인(P3-1, 'Max 구독 범위에서만 처리') |
| DEALER_TAB_IS_AD (D-101) | /partners/dealers의 공식 딜러 채널은 광고다: dealer_channels.disclosure_label은 '광고' 고정, 카드마다 표기, 계약 기간 표시, 링크는 새 탭(rel noopener). 순서는 브랜드 가나다 → contract_start(돈을 더 낸 순서로 정렬하지 않음). 계약 기간이 지나면 보이지 않는다. 양식·연락처 수집·견적 중개 없음. 차종 허브·비교·리포트에는 딜러 카드를 넣지 않는다(D-98) | 2026-10-05 사용자 승인(P3-1) |
| VIDEO_ASSETS_FROM_DATA_ONLY (D-102) | 영상 소재는 공개된 데이터로만 만든다: 확인된 사진(작성자·라이선스 표기 포함), 공식 가격(VAT 표기 그대로), 공식 제원, 게시된 합의 문장(있을 때만). 데이터에 없는 평가·비교·추천 문장 금지. 1단계는 scripts/make-video-scenes.ts가 장면 JSON과 1080×1920 정지 이미지·자막 txt를 dist/에만 출력한다. 합성·업로드·영상 라이브러리(Remotion 등)는 별도 결정 전 금지 | 2026-10-05 사용자 승인(P3-1) |
| PHASE3_GATE_STRUCTURE (D-103) | Phase 3 다음 단계로 넘어가는 판단 구조: 필수 관문(모두 충족해야 함) = 리뷰 합의 게시 차종 수, 광고 방화벽 테스트 통과, 번호판 미처리 공개 사진 0장, 법률 문구(D-99) 사용자 확정. 보조 지표(판단 참고) = 월 방문 세션, 브랜드별 관심 세션, 시승 링크 이동, 비교 조합 수. 각 기준 숫자는 DECISION_NEEDED: PHASE3_GATE_VALUES | 2026-10-05 사용자 승인(구조만). 숫자는 미정 |
| DEALER_CHANNEL_OPS (D-104) | 딜러 채널·배너 운영: 행은 supabase/seed/dealer_channels.csv·ad_slots.csv(사용자 입력)로 들어오고 시드는 공개하지 않는다. /admin/partners에서 ADMIN이 공개를 켜고(listed_by = 그 사람) 배너의 위치(hub_footer·brand_footer·partners)와 브랜드를 배정한다. 계약·노출 기간이 지나면 공개 뷰에서 자동으로 빠진다. /partners/dealers 상단 고정 문구 "광고 · carlens의 비교·합의·사진 선정에 영향을 주지 않습니다", 카드마다 "광고", 링크는 새 탭·noopener·UTM 없음, 연락처 수집 없음. 금지어에 "추천 딜러"·"베스트 딜러" 추가. /partners의 "딜러·튜닝샵 광고 안내"는 고정 요금·순위 미판매·광고 표기·중단 조건을 금액 없이 문장으로 쓴다(법률 검토 전 초안, DECISION_NEEDED: LEGAL_REVIEW_DEALER_TERMS) | 2026-10-05 사용자 승인(P3-2) |
| VIDEO_PIPELINE_STEP1 (D-105) | 영상 1단계: scripts/video/에서 make-video-scenes(형식 price_ladder·photo_tour·spec_glance·consensus — consensus는 게시된 TIER_A만) → render-frames(Playwright로 1080×1920 프레임, 장면마다 페이드인 8프레임 + 정지 1장, 다른 애니메이션 없음, SRT 별도) → assemble.sh(ffmpeg, 자막 번인 선택, 나레이션은 사람이 만든 파일 입력만) → describe(출처·사진 작성자·"AI로 제작한 영상입니다"·광고 없음) → verify(해상도·길이·자막 싱크·금지어·사진 표기). 결과물은 dist/(미커밋). 업로드는 사람이 한다. 출처 도메인은 VIDEO_SITE_URL(없으면 NEXT_PUBLIC_SITE_URL) | 2026-10-05 사용자 승인(P3-2). D-102 확장 |
| VIDEO_LIBRARY (D-106) | 영상 라이브러리(Remotion 등)는 결정 전까지 쓰지 않는다. ffmpeg는 빌드 도구로 허용(개발 PC·CI에 설치, 앱 의존성 아님). Remotion 라이선스 조사는 docs/research/remotion_license_2026-10.md(공식 문서 근거). DECISION_NEEDED: VIDEO_LIBRARY | 2026-10-05 조사만(P3-2) |
| LEGAL_SAFE_OPERATION (D-107) | 딜러·배너 광고는 관련 법령(표시광고법 등)에 맞게 운영한다. 모든 광고에 '광고'를 표기하고 광고주·채널 출처를 명기하며, 효능·우열·'문제없음' 같은 단정 표현과 오해를 부를 수 있는 배치(합의·근거·비교·리포트 옆)를 금지한다. 법령·지침이 바뀌거나 문제가 확인되면 노출을 중단하거나 조건을 바꿀 수 있고 남은 기간은 정산한다. 법률 자문을 요청했거나 받았다는 표현은 쓰지 않는다. LEGAL_REVIEW_DEALER_TERMS DECISION_NEEDED는 이 행으로 종결. | 2026-10-06 사용자 정정 |
| CONSUMER_DOMAIN (D-108) | Lovable 소비자 화면(백로그 트랙 E)은 서브도메인으로 둔다(예: browse.<본 도메인>, 이름은 연결 시 확정). 기존 Vercel 화면(carlens-pi.vercel.app)은 그대로 유지한다. Lovable 화면은 공개 결정 전까지 noindex를 유지한다(백로그 E8·E9). 기존 화면의 색인 상태는 이 결정으로 바꾸지 않는다 | 2026-10-05 사용자 결정(P3-1 재지시) |
| PHASE3_GATE_VALUES_RESOLVED (D-109) | 2026-10-05 오너가 Phase 3 진입을 결정했다. D-103의 필수 관문 4개는 noindex 해제·공개 확장 전 점검표로 유지하되, 숫자 목표는 "게시 차종 1개 이상" 하나만 두고 나머지 세 관문(방화벽 테스트 통과, 번호판 미처리 0장, 법률 문구 확정)은 통과/미통과로 본다. 보조지표는 이름만 관찰하고 목표 숫자를 두지 않는다. PHASE3_GATE_VALUES DECISION_NEEDED 종결. | 2026-10-05 오너 결정 |
| VIDEO_LIBRARY_RESOLVED (D-110) | 영상 라이브러리(Remotion 등)와 유료 음성·생성형 영상 도구는 1단계 영상 10편 이상 업로드 후 별도 결정으로 검토한다. 그 전까지 저장소에 넣지 않는다. VIDEO_LIBRARY DECISION_NEEDED 종결. | 2026-10-05 오너 결정 |
| OPS_DEFECT_LEDGER (D-111) | 반복 결함을 docs/ops/DEFECT_CLASSES.md에 클래스별로 기록하고, 각 클래스에 "재발 시 exit 1을 내는 장치"를 적는다. 장치가 없으면 미해결로 표시한다. | 2026-10-06 사용자 결정(P3-3 티켓) |
| SOURCE_LINK_LIVENESS (D-112) | 공식 가격·제원·사진 출처 URL은 주 1회 생존 검사하고, 실패한 출처는 화면에 "출처 확인 중"으로 표시한다. | 2026-10-06 사용자 결정(P3-3 티켓) |
| DOCS_HONESTY_GUARD (D-113) | 커밋 전 docs·PR 본문에서 「문제없음·법률 검토 완료·확인 요청」 등 사실과 다를 수 있는 표현과 새 KPI 숫자 패턴을 검사한다. | 2026-10-06 사용자 결정(P3-3 티켓) |
| COMPANY_ASSET_BOUNDARY (D-114) | 재직 중 회사 콘테스트·업무로 만든 파일·코드·고객 정보는 carlens에 넣지 않는다. 방법·원칙만 옮긴다. 겸업·귀속·회사 자산 사용 규정 확인 결과는 사용자가 이 행에 추가 기록한다(현재: 미확인). | 2026-10-06 사용자 결정(P3-3 티켓) |
| VIDEO_TECH_EXPLAINER (D-115) | 2단계 영상은 특정 차종이 아닌 자동차 기술 원리 해설만 허용한다. 대본은 출처가 있는 사실만 쓰고 사람이 검수한다. 영상에는 "AI로 제작" 표시와 출처를 넣고, 업로드 시 YouTube 합성 콘텐츠 공개 표시를 체크한다. 특정 차종의 외관·실물을 AI로 합성한 장면, 「점수·순위·추천」, 광고는 금지. 영상 속 가격·제원 주장은 D-102 데이터만 사용. 생성형 영상 도구는 D-110에 따라 영상 10편 업로드 후 별도 결정으로 고르고, 그 전에는 저장소에 키·호출 코드를 넣지 않는다 | 2026-10-06 사용자 승인(권장안) |
| CATALOG_SCOPE_GENESIS (D-116) | 구경 카탈로그(TIER_B)에 국산 프리미엄 브랜드 제네시스 6개 모델(GV60·G70·G80·GV70·GV80·G90)을 더한다. 수입차와 같은 규칙을 쓴다: 가격은 genesis.com 다운로드 센터의 공식 가격표(VAT 포함 명시) "기본 모델" 가격만 넣고, 엔진·구동·인승 변경은 옵션이라 넣지 않는다(D-35). 세제 혜택 적용 후 가격은 쓰지 않는다(D-90). 세대 코드는 공식 페이지에 없으므로 "현행". 사진은 D-83(Commons 명시 라이선스, 사람 확인), 번호판 처리는 D-97. D-80 행은 바꾸지 않고 이 행으로 범위를 넓힌다. 파생 모델(GV60 마그마·G70 슈팅브레이크·일렉트리파이드·블랙·쿠페·LWB)은 이번 범위에 넣지 않는다 | 2026-10-06 사용자 승인(범위 확장, 권장안) |
| PUBLIC_SOURCE_LIST (D-117) | 공개 "참고한 출처" 화면은 권리 상태가 LINK_ONLY 또는 LICENSED로 확정되고 링크 생존 검사(D-112)를 통과한 소스만 보여 준다. 표시 항목은 매체명·제목·국가·날짜·원문 링크·관련 차종으로 한정하고, 권리 확인자 이름·내부 상태·RESTRICTED 소스는 노출하지 않는다. 광고·점수·순위·「추천」을 넣지 않는다. 안내 문구는 D-99를 따르며 「법률 확인 완료·문제없음」 표현을 쓰지 않는다. 수정·삭제 요청 창구는 운영 이메일 carlens.partners@gmail.com 주소를 화면에 표시하는 방식으로 하고, 입력 폼·방문자 연락처 수집은 하지 않는다. 요청이 오면 사람이 해당 소스의 권리 상태를 RESTRICTED로 바꾸고, 그 즉시 공개 뷰에서 제외된다 | 2026-10-06 사용자 승인 |
| OFFLINE_WRITER (D-118) | 게시 초안(Writer)은 API 호출 대신 Claude Code 세션이 쓸 수 있다. ① `pnpm export:writer <페이지 종류> <세대>`가 API Writer와 같은 입력(승인된 claim·합의·한국 트림·트림 차이)을 dist/offline/writer/에 내보내고(DB 읽기만) ② 세션이 prompts/writer.md 규칙대로 모든 문장에 claim_ids 또는 trim_ids를 단 초안을 쓰고 ③ `pnpm import:writer`가 같은 createDraft 경로로 넣는다. 가져올 때 입력을 DB에서 다시 만들고 스키마·인용·kr_delta 검사를 그대로 적용하므로, 인용 없는 문장이나 입력에 없는 claim이 있으면 422로 아무것도 저장하지 않는다. 결과는 DRAFT까지이며 workflow_runs에 model_id offline-session, 비용 0, prompt_version 끝에 -offline으로 남는다. FACT_CHECK·승인(사람, approvals 해시)·게시는 바뀌지 않는다. 내보낸 파일은 로컬에만 두고 가져오기 후 삭제한다 | 2026-10-06 사용자 승인(권장안) |
| MAPPING_BULK_CONFIRM (D-119) | 트림 매핑은 목록에서 여러 리뷰를 골라 한 번에 확정할 수 있다. 확정은 사람이 누르고(HUMAN), 줄마다 미리 보여 준 계획만 적용한다. 국내 리뷰는 매처가 맞춘 트림과 SAME. 해외 리뷰는 리뷰 트림 후보가 국내 트림과 맞으면 점수가 가장 높은 트림과 CLOSE(같은 점수 후보가 여럿이면 메모에 함께 적음), 메모 틀과 해외 기본값(가성비 일부, A/S·잔존가치·프로모션·국내 옵션 적용 안 됨)을 쓴다. 후보가 없거나 맞는 국내 트림이 없으면 관계 UNKNOWN(트림 확인 안 됨)으로 국내 트림 없이 확정하고, 트림에 따라 다른 항목(승차감·핸들링·정숙성·파워트레인·연비)은 일부로 둔다. UNKNOWN은 공개 화면과 초안에 "리뷰 차량 트림 확인 안 됨"으로 표시하며 국내 트림 차이를 주장하지 않는다. 개별 매핑 화면은 그대로 쓸 수 있다 | 2026-10-06 사용자 승인(권장안) |
| BRAND_RENAME (D-120) | 소비자 화면과 유튜브 채널의 서비스명을 「차구경」으로 한다(부제 「프리미엄 차」, 채널 youtube.com/@chagugyeong, 게시 주소 chagugyeong.lovable.app). carlens는 저장소명·내부 식별자·기존 Vercel 주소(D-108)로만 남긴다. 도메인·상표 출원은 미정 | 2026-10-07 사용자 결정. 사유: 같은 이름의 유튜브 채널이 여러 개 있고 carlens.co.kr이 리스·장기렌트 비교 서비스 「카렌즈」로 쓰이고 있음 |
| LOVABLE_EVENT_EXCEPTION (D-121) | D-108의 Lovable 소비자 화면(https://chagugyeong.lovable.app)은 공개 v_* 뷰를 anon 키로 읽기만 하는 것이 원칙이다. 예외로 이 화면이 POST /api/v1/events 한 곳에만 익명 이벤트를 보내는 것을 허용한다. 그 밖의 쓰기는 계속 금지다. 조건: ① 허용 출처는 https://chagugyeong.lovable.app 하나(config/analytics.ts의 CROSS_ORIGIN_EVENT_ORIGIN, 도메인이 바뀌면 이 값만 바꾼다). ② event_name은 EVENTS 13개만(새 이름·새 enum·마이그레이션 없음). ③ 세션은 브라우저가 만든 임의 UUID(본문 session_id, 쿠키 없음). ④ 이름·메일·전화 등 연락처를 받지 않는다. ⑤ 외부 분석·광고 스크립트를 쓰지 않는다. ⑥ rate limit(EVENT_RATE_LIMIT)·봇 필터·payload 2KB 제한은 기존 그대로. 이 요청은 channel_ref를 "lovable"로 기록한다. 만료 없음 | 2026-10-07 사용자 결정. 행사용 실험(E-track, D-38~D-53)과 무관 |
| CATALOG_SCOPE_POLESTAR_MINI (D-122) | 구경 카탈로그(TIER_B)에 폴스타와 MINI를 더한다. MINI는 프리미엄 소형차 브랜드로 보고 범위에 넣으며, 서비스 문구(D-120 부제 「프리미엄 차」)는 바꾸지 않는다. 두 브랜드는 리뷰 분석(TIER_A, D-87) 대상이 아니다. 규칙은 D-116과 같다: 가격은 공식 한국 사이트·가격표에 표시된 값만(D-35, VAT 표기가 없으면 D-90 NOT_STATED), 옵션·패키지 제외, 세대 코드는 공식 표기가 없으면 "현행", 제원은 D-93, 사진은 D-83 후보(human_checked=false), 공개는 사람이 한다(D-88). 국내 출시 예정 차종은 판매 시작 전까지 넣지 않는다. D-80 행은 바꾸지 않는다 | 2026-10-07 사용자 결정. 같은 날 사용자 승인(권장안): 새 편집 차급 2개(PREMIUM_SUBCOMPACT_HATCH 소형 프리미엄 해치백, PREMIUM_SUBCOMPACT_CONVERTIBLE 소형 프리미엄 컨버터블), 폴스타 2 포함(공식 사양 페이지에 트림별 가격), MINI JCW는 가격이 표시된 트림만(「추후 공개」 제외), brands.country_code 폴스타 SE·MINI GB, 시승 링크 2개(D-92). MINI 트림명은 차종별 옵션 리스트 표기를 따른다(전체 가격표와 표기가 다른 2건 포함, 가격은 같음) |

### E-track 결정 (Phase 2+ 실험, 2026-10-02)

번호는 PR #5(D-28~D-37)와 겹치지 않도록 D-38부터 부여한다. 이 절은 V1 범위·값을 바꾸지 않는다.

| key | value | note |
|---|---|---|
| BROWSE_MODE_POSITIONING (D-38) | 구경형은 V1(14일) 범위 밖의 Phase 2+ 실험 트랙이다. V1 데이터층(claim 그래프, 승인 규칙, check_publish_gate)은 변경하지 않는다. 구경형은 그 위의 표시·수요 신호 레이어다 | 2026-10-02 결정. 구경형 = 구매 의사와 무관하게 차를 돌려 보며 상상하는 사용 방식 |
| INTEREST_SIGNAL (D-39) | "보고 싶어요"는 차종 slug별 익명 집계 카운터다. 이름·이메일·IP·기기 식별자를 저장하지 않는다. 용도는 다음에 정리할 차종의 우선순위 참고에 한정하고, consensus 점수·순위에 영향을 주지 않으며 매출 KPI로 환산하지 않는다 | 2026-10-02 결정 |
| EVENT_EXPERIMENT_RULES (D-40) | 실험물은 experiments/event-1007/ 에만 둔다. 이미지는 라이선스가 확인된 것 또는 유튜브 임베드만 쓰고, AI 생성 차량 이미지와 후기 원문 복사를 금지한다. 개인정보는 이메일만 받고 수집·이용 동의 문구를 둔다. 광고 칸에는 "광고" 표기를 붙이고 consensus와 분리한다. Lovable 프로젝트는 운영 Supabase와 공유하지 않는다(D-27) | 2026-10-02 결정 |
| EVENT_PRICE_SOURCE (D-41) | 가격은 공식 가격표만 쓴다(BMW 코리아 2026년 9월, 벤츠코리아 2026.09.10). 가격 기준 표기: VAT 포함·옵션·등록비 제외(BMW 가격표 기준). 벤츠 가격표는 VAT 표기가 없어 "VAT 여부 미확인"으로 표시한다. 연식이 섞인 벤츠 표에서는 26년식만 쓴다 | 2026-10-02 결정 |
| EVENT_PII_EXCEPTION (D-42) | E-track(행사 실험 페이지)은 V1 범위 규칙(CLAUDE.md 범위 밖 목록, 01 §4, 05 §5)의 적용 대상이 아니다(D-38). E-track에서는 이메일만, 수집·이용 동의 후에만 받는다. 용도는 알림 발송과 문의 응대로 한정한다. 수집 데이터는 V1 DB와 연결하지 않는다. V1 앱(apps/web)의 개인정보·뉴스레터·수익 링크 제외 규칙은 그대로다 | 2026-10-02 결정. 알림 신청은 서버 수집, 딜러·업체 문의는 mailto 링크로 처리해 수집을 최소화한다 |
| EVENT_CONSENT_TERMS (D-43) | 수집 항목은 이메일. 수집·이용 목적은 알림 발송과 문의 응대. 수집 주체는 사용자 본인(carlens 베타 운영자) 명의이며 소속 회사 명의로 수집하지 않는다. 연락처는 행사 전용 별도 이메일(실제 주소는 저장소에 넣지 않고 Lovable 설정·화면에서만 입력, D-16 원칙). 보유 기간은 베타 종료 시 또는 수신 거부 시 즉시 파기하며, 베타 종료일은 [사용자 결정 필요]로 남긴다. 동의 거부 시에도 합의·구경 화면은 이용 가능 | 2026-10-02 결정. 개인정보 보호법 요건과 겸업 규정은 법무·사규 확인 필요 |
| REVIEW_COMMON_DISPLAY (D-44) | "공통" 표시는 M ≥ MIN_REVIEWS_FOR_DISPLAY(00 §4의 기존 값 참조, 새 숫자를 만들지 않는다). 미달이면 "참고 의견(출처 M개)"으로 구분 표기한다. V1 VOTE_RULE을 참조하되, E-track 화면에는 중립(NEU) 표가 없으므로 같은 출처×dimension에서 긍정·부정 동률이면 N·M 집계에서 제외한다. "이런 분께 맞음" 칸은 판정 규칙이 정해질 때까지 데이터가 있어도 숨긴다 | 2026-10-02 결정(E-track r3). 2026-10-02 보정(r4): VOTE_RULE 동률 처리 문구 |
| EVENT_IMAGE_FORMAT (D-45) | 이미지는 data/images.json으로만 넣는다. 필드 car_slug, image_url, license, author, source_page_url, retrieved_at, human_checked. human_checked가 true인 행만 렌더링하고 출처·라이선스를 화면에 표기한다 | 2026-10-02 결정(E-track r3) |
| INTEREST_PER_MODEL (D-46) | "보고 싶어요"는 차종(모델) 단위 slug로 집계하며 카드를 합치지 않는다. 서버 집계 시 브라우저당 on 상태를 1로 간주하고 해제 시 0으로 둔다(멱등) | 2026-10-02 결정(E-track r3) |
| FUEL_FIELD_RULE (D-47) | 알려진 사실만 fuel에 넣고 fuel_status를 남긴다. fuel_status 허용 값: "일반 상식, 공식 확인 전", "트림명 규칙, 공식 확인 전". 모르면 null로 두고 연료 필터에서 제외한다 | 2026-10-02 결정(E-track r3). 2026-10-02 보정(r4): 허용 값에 트림명 규칙 추가 |
| IMAGE_LOADING (D-48) | 이미지는 재배포를 허용하는 라이선스일 때만 images.json에 넣고, 파일은 저장소 또는 Lovable 에셋에 직접 포함한다. 외부 URL 이미지는 렌더링하지 않는다(첫 로드 외부 요청 0건 유지). 라이선스가 불명확하면 넣지 않는다 | 2026-10-02 결정(E-track r4) |
| DIMENSION_LABELS_KO (D-49) | 화면 표기는 data/dimension_labels.json(키 = claim_dimension 14개 전체): RIDE 승차감, HANDLING 핸들링, NVH 정숙성(소음·진동), POWERTRAIN 파워트레인, EFFICIENCY 연비·효율, INTERIOR_QUALITY 실내 품질, INFOTAINMENT 인포테인먼트, SECOND_ROW 2열 공간, CARGO 적재 공간, VALUE 가성비, AS_NETWORK A/S 네트워크, RESIDUAL 잔존가치, PROMOTION_VOLATILITY 프로모션 변동, KR_OPTION_FIT 국내 옵션 적합성 | 2026-10-02 결정(E-track r4). 저장 값은 enum 코드 그대로 |
| REVIEW_DRAFT_FLOW (D-50) | 후기 데이터는 draft(data/reviews.draft.json) → 사용자 원문 대조 → set-checked로 reviews.json 생성의 순서로만 넣고, 초안 단계에서 reviews.json에 직접 쓰지 않는다. human_checked는 출처 단위(URL)로 켠다 | 2026-10-02 결정(E-track r5). 검사: npm run validate:reviews, 생성: scripts/set-checked.mjs |
| REVIEW_SOURCE_TYPE (D-51) | reviews.json·reviews.draft.json의 source_type 허용 값은 blog, youtube, community, article, survey. 그 밖의 값은 validate-reviews에서 오류로 처리한다 | 2026-10-02 결정(E-track r6). 화면은 youtube만 클릭 후 임베드로 따로 다룬다 |
| EVENT_AUDIT_RULE (D-52) | Lovable 결과물은 배포 URL에 experiments/event-1007/scripts/audit-url.mjs를 실행해 FAIL 0건이어야 공개한다. WARN은 사용자가 확인한다. 허용 외부 호스트 목록은 data/audit_allowed_hosts.json, 금지어·예외 안내 문장·표기 검사어 목록은 data/audit_rules.json이 단일 출처다. 가격 검사는 data/trims_preview.json 값을 기준으로 한다(빈 값이면 숫자 표시 FAIL, 숫자면 같은 값이어야 하고 VAT 여부 미확인 가격은 그 표기가 함께 있어야 함) | 2026-10-02 결정(E-track r7). 가격 검사 기준은 사용자 선택(데이터 기준). 금지어 예외는 금지어를 부정하는 안내 문장만 정확히 일치할 때 |
| EVENT_BACKUP_AND_SIGNAL (D-53) | 백업 배포는 reference를 단일 HTML로 만든 파일(experiments/event-1007/scripts/build-backup.mjs, dist/는 커밋하지 않음)이며, 행사 주소·베타 종료일은 실행 시 환경변수로만 치환하고 저장소에 비밀을 두지 않는다. 신호 수집은 운영 carlens DB와 분리된 별도 Supabase 프로젝트에서 차종별 익명 집계(RPC +1/-1, 음수 금지)와 동의한 이메일만 저장한다(lovable/optional_backend.sql, service_role 미사용, 이메일 읽기 정책 없음). 실행 확인(check-optional-backend --exec 통과)이 안 된 SQL은 공개 전에 사용하지 않는다 | 2026-10-02 결정(E-track r8). 데이터 보유 기간은 D-43 미결 그대로 |
| PHOTO_VERIFY (D-54) | E-track 사진은 파일 페이지에서 라이선스·작성자·원본 URL을 직접 확인한 재배포 허용 사진만 reference/assets/에 가로 1600px 이하 WebP로 둔다. data/images.json에는 license·license_url·author·source_page_url·changes(수정 내용)·retrieved_at을 적고 human_checked는 false로 시작하며, 사용자가 확인한 뒤에만 true로 바꾼다. 화면에는 human_checked:true만, 항상 작성자·라이선스·출처·수정 내용과 함께 표시한다. 모터쇼 사진, 다른 차종(i5 등), 다른 시장 차체(중국 롱휠베이스 등)는 쓰지 않는다. audit-url은 표기 누락과 미확인 사진 노출을 FAIL로 본다 | 2026-10-02 결정(E-track r10) |
| CLICK_TO_LOAD_VIDEO (D-55) | 영상은 data/verified_sources.json(사용자가 원문 대조한 출처)의 YouTube 행에서만 가져오고, 썸네일을 저장하지 않고 제목·채널 텍스트 카드로 보여 준다. youtube-nocookie iframe은 클릭 뒤에만 넣으며 첫 로드 YouTube 계열 요청은 audit FAIL이다. 목록이 없으면 "영상 준비중"으로 둔다 | 2026-10-02 결정(E-track r10) |
| SOURCE_COUNTRY (D-56) | reviews.json·reviews.draft.json에 선택 필드 source_country(KR, INT)를 둔다(D-51 source_type 옆). 다른 값은 validate-reviews 오류다. 화면의 "국내 N · 해외 M"과 근거 패널 배지는 실제로 적힌 값만 세며, 값이 없는 출처는 "국가 미기재"로 두고 호스트 등으로 추측하지 않는다. 사람이 확인한 후기가 없는 차종이 있으면 화면에 "예시 · 원문 대조 전" 배지를 띄우고 audit-url은 공개 전 FAIL로 처리한다 | 2026-10-02 결정(E-track r10) |
| CARDNEWS_FLOW (D-57) | 카드뉴스는 scripts/build-cardnews.mjs가 데이터로 5장(1080×1350 PNG)을 만든다(dist/, 커밋하지 않음). 확인된 후기(reviews.json human_checked:true)가 있으면 그것만, 없으면 초안을 쓰되 모든 장에 "예시 · 원문 대조 전" 배지와 출처 개수를 넣고 파일명에 DO-NOT-PUBLISH를 붙인다. 문구는 항목 이름과 개수로만 만들고 원문 문장을 복사하지 않는다. 배포 URL은 환경변수 CARLENS_URL로만 받는다. audit-url --cardnews FAIL이 있으면 공유하지 않는다 | 2026-10-02 결정(E-track r10). 데이터 원천은 사용자 선택(확인분 우선, 없으면 초안+배지) |
| DEMO_SECTION_NO_NUMBERS (D-58) | 사업자·딜러 시연 섹션("이 화면은 이렇게 만들어집니다")은 출처 → 주장 → 근거 → 한국 트림 → 합의 단계 그림과 설명만 두고, 건수·전환율·매출 등 숫자 문구를 넣지 않는다. 문의는 D-42 mailto만 쓴다 | 2026-10-02 결정(E-track r10) |
| BROWSE_LAYER_SCOPE (D-61) | 구경 띠(가로 스크롤 큰 카드 10장, 상세 패널, 다음 차, 나의 차고, 가격대로 구경)는 E-track 참조 화면에만 둔다. 차종은 cars.json 10개, 사진은 images.json human_checked:true만, 영상은 D-55, 가격은 trims_preview.json만 쓴다. 준비중(coming_soon) 차종은 "가격·후기 준비중"만 쓰고 카드에 숫자·평가 문구를 두지 않는다(audit FAIL). "보고 싶어요" 버튼도 숫자 없이 상태만 표시한다. 점수·순위·"인기"·"추천" 배지와 저장 수 표시는 금지한다 | 2026-10-02 결정(E-track r11). 버튼 숫자 제거는 사용자 선택 |
| DREAM_GARAGE_LOCAL (D-62) | "나의 차고"(♥ 갖고 싶은 차 / ⭐ 타보고 싶은 차)는 localStorage 키 carlens.garage.v1에만 차종 slug 단위로 저장하고(D-46), 막히면 메모리로 동작한다. "보고 싶어요"(carlens.interest.v1)·알림 신청과 키를 나누며 서버로 보내지 않는다 | 2026-10-02 결정(E-track r11) |
| DISCOVERY_EDGES_MANUAL (D-63) | "다음에 구경할 차"는 data/discovery_edges.json(from_slug, to_slug, reason_ko, 수동 작성)으로만 정하며 후보는 cars.json 안에서만 고른다. reason_ko는 같은 브랜드·차체·연료·연료 구성·금액대처럼 cars.json에서 확인되는 사실만 쓰고, 값의 상태가 공식 확인 전이면 그렇게 표시한다. 취향·평가 표현은 금지하며 테스트가 각 이유를 데이터와 대조한다 | 2026-10-02 결정(E-track r11) |
| EVENT_NAMES_NOT_SENT (D-64) | 화면 동작 이벤트 이름 DISCOVER, VEHICLE_VIEW, SAVE, NEXT_CAR는 상수와 메모리 기록으로만 둔다. 선택 백엔드 SQL이 실행·확인되기 전에는 전송하지 않으며, 전송 경로는 D-53을 따른다 | 2026-10-02 결정(E-track r11) |
| NO_GARAGE_TOTAL (D-65) | 나의 차고와 가격대로 구경에는 합계 금액·평균·차액을 만들지 않는다. 가격은 트림별 공식 가격만 보이며 벤츠는 VAT 여부 미확인 표기를 유지한다(D-41) | 2026-10-02 결정(E-track r11) |
| VEHICLE_SOURCE_EXPANSION (D-66) | E-track에서는 차종 추가와 준비중 차종의 트림·가격 채우기를 허용한다(D-61의 "cars.json 10개" 한정을 E-track에 한해 넓힘. V1 대상 차종은 그대로). 출처는 data/official_price_sources.json에 적힌 것, 즉 사용자가 승인한 한국 공식 가격표·공식 홈페이지 모델 페이지 또는 사용자가 제공한 공식 가격표 파일뿐이며(글로벌 사양 기준 구성기 페이지는 제외), 사람이 한 번씩 열어 읽고 행마다 price_source_url 또는 price_source_file과 retrieved_at을 남긴다. 가격에 포함된 항목이 브랜드마다 다르면(예: 랜드로버의 블랙박스·하이패스·ONE CARE) 출처 메모에 적는다. 자동 수집기·예약 실행·로그인/차단 우회는 하지 않는다. 가격이 없으면 빈 값("가격 확인 전"), VAT 포함이 명시되지 않으면 "VAT 여부 미확인"(D-35/D-41)이며 추정·환산은 하지 않는다. 준비중 차종은 카드에 숫자를 두지 않고, 공식 가격이 있으면 상세 패널과 가격 사다리(차종 선택)·가격대로 구경에서만 보인다. 연료는 가격표·홈페이지 표기 또는 트림명 규칙(D-47)으로 적고 서로 다르면 비워 둔다 | 2026-10-02 결정(E-track r12). 범위·방식·대상·불확실 가격 처리는 사용자 선택(E-track만, 수동 1회 조회, 준비중 8개부터, 현 규칙 유지) |
| PHOTO_LED_BROWSE (D-67) | E-track 구경 화면은 사진이 먼저다: 구경 띠를 헤드라인 바로 아래에 두고 조건 필터는 그 아래, 상세 패널은 큰 사진 + 썸네일 갤러리(사진마다 작성자·라이선스 표기)로 시작하며 한국 가격은 접힌 상태로 둔다. 10개 차종 모두 Wikimedia Commons에서 라이선스(CC BY / CC BY-SA 4.0 / CC0)·작성자·원본을 확인한 사진을 차종당 3장 이상 두고(D-54 절차 그대로, human_checked:false로 시작), 모터쇼가 아닌 판매 행사장·쇼핑몰·주행센터 등의 전시차 사진은 사용자 승인 시 photo_note에 장소를 적어 쓸 수 있다. 다채널 후기 자동 축적·크롤링은 proposals/source_collection_review.md 검토 뒤 별도 결정 전까지 하지 않는다 | 2026-10-02 결정(E-track r13). 사진 출처·화면 순서는 사용자 선택 |
| EXPERT_COMMENT_PARAPHRASE_ONLY (D-70) | "전문가는 이렇게 봤어요" 카드는 data/verified_sources.json에 사용자가 넣은 유튜브 출처의 reviews.json 행(human_checked:true)만 쓴다. 카드는 채널명·국가 배지·항목별 생성 문장("○○는 승차감을 좋게 봤어요")·사용자가 확인한 재서술 요약·좋다/아쉽다 1표 라벨·영상 링크(timestamp_sec가 있으면 그 지점, 새 탭, rel noopener noreferrer)로 이루어진다. 원문 문장 복사와 따옴표 직접 인용은 금지하고, validate-reviews는 claim_summary_ko의 큰따옴표·꺾쇠 인용 부호를 오류, 80자 초과를 경고로 처리한다. 유튜브 행은 채널명이 필수다. 자막·본문 수집 코드는 두지 않는다 | 2026-10-02 결정(E-track r14) |
| EXPERT_ORDER_FIXED (D-71) | 전문가 카드는 채널명 순(ko 정렬)으로 고정하고, 같은 항목에서 채널 사이 입장이 갈리면 "엇갈린 시선" 묶음에 좋게 본 채널·아쉽게 본 채널을 나란히 둔다. 어느 쪽이 맞다는 해석·평가 문구는 쓰지 않는다. 한 채널 × 한 항목 = 한 표(D-44) | 2026-10-02 결정(E-track r14) |
| EXPERT_SECTION_HIDDEN_WHEN_EMPTY (D-72) | 그 차종에 확인된 유튜브 행이 없으면 섹션 전체를 숨기고 "영상 후기 준비중"만 보인다. 카드뉴스의 "전문가는 이렇게 봤어요" 장은 확인된 행이 2개 이상일 때만 만들며, 문구는 채널명·항목·입장으로 생성하고 링크 도메인을 표기한다 | 2026-10-02 결정(E-track r14) |
| AI_SUMMARY_LABEL (D-73) | 전문가 카드에는 항상 "AI 요약 · 사람이 확인"을 표기하고, verified_sources.json 항목({url, summary_tool?, summary_note_url?})이나 후기 행에 summary_tool이 있으면 도구명을 붙인다. summary_note_url은 https 새 탭 링크로만 연결하며 요약 본문·캡처·AI 인포그래픽은 저장소에 복사하지 않는다. 이번 범위에서 새 차종·미국 사양·미국 가격은 표시하지 않는다 | 2026-10-02 결정(E-track r14 보강) |
| AFFILIATION_DISCLOSURE (D-74) | 관계 공개 문구는 data/disclosure.json이 단일 출처이며 "이렇게 만듭니다" 섹션에 그대로 표시한다(값은 사용자가 최종 확정, confirmed_by_user). audit-url은 문구가 없으면 FAIL, 문구 주변에 광고성 단정 표현(promo_words: 최고·1위·추천 등)이 붙으면 FAIL, 확정 전이면 WARN | 2026-10-02 결정(E-track r14 보강). 문구 초안은 사용자 제시 |
| REHEARSAL_MODE (D-75) | 모드는 자동으로 정한다: data/reviews.json에 human_checked:true 행이 0이면 rehearsal, 1 이상이면 normal(--mode로만 강제). rehearsal에서는 후기에 기대는 것(합의 지도 탭·칸·수치, 샘플·예시 배지, 전문가 카드, 근거 패널, 국가별 시선, 카드의 합의·준비중 문구, 푸터 샘플 문장)을 모두 숨기고 합의 지도 자리에 "후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다" 한 곳만 둔다. 보이는 것은 헤드라인·구경 띠·가격 사다리·방법·관계 공개·함께하기·개인정보 안내. audit-url은 rehearsal에서 "확인된 후기 없음"을 WARN("후기 없음, 리허설 모드")으로 내리고, 후기 표시가 하나라도 새거나 안내가 없으면 FAIL. build-lovable-bundle(맨 앞 MODE 줄)·build-backup·build-cardnews(가격표 2장, 초안 미사용)도 같은 규칙. 확인 전 후기·확인 전 사진·샘플 수치는 어떤 모드에서도 공개하지 않는다 | 2026-10-02 결정(E-track r15) |
| PHOTO_REVIEW_SHEET (D-76) | 사진 확인은 make-photo-sheet.mjs가 만든 로컬 HTML 표(dist/photo-sheet/, 커밋 안 함: 썸네일·차종·파일명·라이선스·작성자·원본 링크·photo_note·얼굴/번호판/간판 체크·사용/제외/보류)로 하고, set-photo-checked.mjs --ok/--reject(--dry-run 먼저)로 images.json에 반영한다. ok는 human_checked:true, reject는 rejected:true(human_checked:false, 기록은 남김)이며 rejected 사진은 화면·번들·백업·Lovable 사진 묶음 어디에도 들어가지 않는다. 기본 data 폴더면 embed-data를 자동 실행한다 | 2026-10-02 결정(E-track r15) |
| SUMMARY_LABEL_BY_TOOL (D-77) | 전문가 카드 요약 표기는 summary_tool이 있으면 "AI 요약 · 사람이 확인 · 도구명", 없으면 "직접 정리"(D-73 개정). audit-url은 표기가 없거나 데이터와 다르면(도구가 있는데 AI 표기 없음, 도구가 없는데 "직접 정리" 없음) FAIL | 2026-10-02 결정(E-track r15) |
