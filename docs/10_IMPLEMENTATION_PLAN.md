# 10_IMPLEMENTATION_PLAN — 구현 로드맵 (태스크 번호 기준)

이 파일은 사람이 작성한 기준 로드맵이다. Claude Code는 Session 0에서 §A~§C를 채우고, 이후 매 세션 끝에 §D 태스크 상태와 §E 세션 로그를 갱신한다. 태스크 번호(`T<세션>.<순번>`)는 바꾸지 않는다. 새 태스크가 필요하면 해당 세션 끝 번호 뒤에 추가하고 사유를 적는다. docs/00~05가 이 파일보다 우선한다.

표기: 담당 `CC` = Claude Code, `H` = 사람. 상태는 `todo / doing / done / blocked`. 시간은 계획 추정치(사람 시간 기준이 아닌 세션 작업량)다.

## A. Repository status (Session 0에서 CC가 채움)
—

## B. Gap matrix (Session 0에서 CC가 채움)
—

## C. 마이그레이션 순서 (Session 0에서 CC가 확정, 아래는 기준안)
| 순번 | 파일 | 내용 |
|---|---|---|
| M1 | `0001_enums.sql` | 02_DATA_MODEL §2 enum 20개 |
| M2 | `0002_master.sql` | brands, segments, vehicles, generations, markets, trims, trim_price_history, app_config |
| M3 | `0003_sources_claims.sql` | reviewers, sources, source_snapshots, reviews, claims, claim_evidence, claim_verifications |
| M4 | `0004_mappings.sql` | trim_mappings, trim_mapping_dimensions |
| M5 | `0005_contents.sql` | contents, content_claims, assets, publications, users, approvals, workflow_runs, state_transitions, analytics_events, consensus_snapshots |
| M6 | `0006_functions.sql` | content_hash(), transition(), check_publish_gate(), publish_gate_report() |
| M7 | `0007_rls.sql` | RLS 정책(anon/authenticated/service) |
| M8 | `0008_views.sql` | review_dimension_votes, v_vehicle_hub, v_consensus_latest, v_compare, v_claim_public |
| M9 | `0009_seed_static.sql` | state_transitions 34행, app_config, markets (CSV와 동일 값) |

## D. 태스크 로드맵

### Session 0 — 계획 (Day 1, Plan Mode)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T0.1 | 저장소 번들 배치·커밋, .env.local 작성 | H | git 초기 커밋 | CLAUDE.md, docs/00~05, prompts/, supabase/seed/, .claude/ 존재 | — | todo |
| T0.2 | Supabase·Anthropic·Vercel 계정과 키 확보 | H | .env.local | 환경변수 8개 값 존재 | — | todo |
| T0.3 | 로컬 도구 설치 (Node 20, pnpm, Supabase CLI, Docker) | H | — | `supabase start` 성공 | — | todo |
| T0.4 | `/session 0` 실행 — 저장소·docs 분석, §A·§B 작성 | CC | 이 파일 §A, §B | gap matrix에 docs 섹션별 구현 단위 매핑 | T0.1 | todo |
| T0.5 | 마이그레이션 순서 확정, 테스트 매트릭스, 위험 목록 | CC | §C 확정, 테스트 매트릭스, DECISION_NEEDED/DOC_CONFLICT 목록 | 사람이 읽고 승인 가능한 상태 | T0.4 | todo |
| T0.6 | DECISION_NEEDED 처리 → 00_DECISIONS.md 갱신 | H | 00_DECISIONS.md | 미결 0 또는 "의도적 미결"로 표기 | T0.5 | todo |

### Session 1 — 스캐폴드·도메인 타입 (Day 1~2)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T1.1 | pnpm 모노레포 스캐폴드 (apps/web, packages/schemas, packages/consensus) | CC | package.json, pnpm-workspace.yaml, tsconfig strict | `pnpm install`, `pnpm -r typecheck` 통과 | T0.6 | todo |
| T1.2 | Next.js App Router + Tailwind 초기화, 빈 레이아웃 | CC | apps/web | `pnpm dev` 기동 | T1.1 | todo |
| T1.3 | Zod enum 12종 (02_DATA_MODEL §2와 1:1) + 동등성 테스트 | CC | packages/schemas/enums.ts, enums.test.ts | 테스트가 enum 값 목록을 02_DATA_MODEL에서 파싱해 비교 | T1.1 | todo |
| T1.4 | ExtractorOutput, WriterOutput, EntityParserOutput Zod | CC | packages/schemas/agents.ts | KR 축 4개 입력 시 Zod 거부 테스트 | T1.3 | todo |
| T1.5 | config/agents.ts, publish-gates.ts, analytics.ts, lint-phrases.ts | CC | config/*.ts | 값이 00_DECISIONS와 일치(수동 확인 + 주석에 key 명시) | T1.3 | todo |
| T1.6 | packages/consensus 골격 + 픽스처 자리 | CC | index.ts(throw not implemented), fixtures/ | 빌드 통과 | T1.1 | todo |
| T1.7 | synthetic 리뷰 4편 (en 2, ko 2), 리뷰어·매체 가상, 트림명만 실제 | CC | tests/fixtures/synthetic/*.md | 파일명·frontmatter에 synthetic 표기 | T1.1 | todo |
| T1.8 | Vitest 설정, `pnpm test` 스크립트, CI 없이 로컬만 | CC | vitest.config.ts | `pnpm test` 녹색 | T1.3 | todo |

### Session 2 — 스키마·RLS·전이 함수·뷰 (Day 2, PR 1개, 체크포인트 3개)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T2.1 | [2A] Supabase 프로젝트 init, M1~M5 마이그레이션 | CC | supabase/migrations/0001~0005 | `pnpm db:reset` 통과 | T1.8 | todo |
| T2.2 | [2A] 체크 제약·인덱스·트리거(claims.polarity NN for OPINION/COMPARISON, original_excerpt ≤200, assets.rights_status=OWN) | CC | 동일 파일 | 제약 위반 INSERT가 실패하는 SQL 테스트 | T2.1 | todo |
| T2.3 | [2B] M9 정적 시드(state_transitions 34행, app_config, markets) | CC | 0009 | 행 수 테스트 | T2.1 | todo |
| T2.4 | [2B] content_hash(), transition() (전이표 조회, APPROVED는 HUMAN+approvals 해시, PUBLISHED는 게이트) | CC | 0006 | 테스트 (b)(c)(d)(e) | T2.3 | todo |
| T2.5 | [2B] RLS 정책 M7 + users 테이블 ↔ auth.users 연결 | CC | 0007 | 테스트 (a): anon은 v_* 외 SELECT 불가 | T2.4 | todo |
| T2.6 | [2C] review_dimension_votes 뷰 (다수결, 동률 NEU, applicability 조인) | CC | 0008 | 뷰 결과 테스트 (SQL 픽스처) | T2.2 | todo |
| T2.7 | [2C] v_vehicle_hub, v_consensus_latest, v_compare, v_claim_public | CC | 0008 | v_claim_public에 excerpt 컬럼 없음 테스트 | T2.6 | todo |
| T2.8 | [2C] check_publish_gate(), publish_gate_report() | CC | 0006 | 테스트 (f): evidence 없는 claim 포함 시 false + 사유 | T2.4, T2.7 | todo |
| T2.9 | `pnpm db:types` 타입 생성, DB 테스트 러너 스크립트 | CC | src/types/supabase.ts, supabase/tests/*.sql | `pnpm test` + `pnpm db:test` 녹색 | T2.8 | todo |

### Session 3 — 시드·Source Inbox·Ingestion (Day 3~4)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T3.1 | trims_kr.csv 실제 값 입력 (G60, W214 KR 트림·가격·공식 URL) | H | supabase/seed/trims_kr.csv | 빈 가격 행 0 | — | todo |
| T3.2 | sources.csv 16개 URL 입력 (차량당 텍스트 6 + 영상 2, 국가 2+) | H | supabase/seed/sources.csv | 16행 | — | todo |
| T3.3 | scripts/seed.ts (CSV → 마스터 테이블, 주석 행 무시, 빈 가격 경고) | CC | scripts/seed.ts, `pnpm seed` | 시드 후 G60/W214 KR 트림 조회 | T2.9 | todo |
| T3.4 | Supabase Auth 매직링크 로그인, /admin 미들웨어(app_role 확인) | CC | apps/web/src/app/admin/layout.tsx, middleware.ts | EDITOR 아니면 403 테스트 | T2.5 | todo |
| T3.5 | 서버 전용 DB 클라이언트 `src/lib/db/server.ts` + service role import 금지 lint | CC | server.ts, eslint rule | 다른 경로 import 시 lint 실패 | T3.4 | todo |
| T3.6 | POST /api/v1/admin/sources (url_hash 중복 409) | CC | route.ts | 테스트 | T3.5 | todo |
| T3.7 | Ingestor: ARTICLE fetch(robots 준수, 1회) → 본문 정제 → Storage `source-raw` → source_snapshots → reviews 행; 실패 시 fetch_error + fallback | CC | src/lib/ingest/*.ts, POST …/ingest | 로컬 정적 파일 URL로 INGESTED; robots 불허 → LINK_ONLY | T3.6 | todo |
| T3.8 | MANUAL_NOTE / MANUAL_TEXT 입력 경로 | CC | 동일 | 텍스트 입력 → INGESTED | T3.7 | todo |
| T3.9 | /admin/sources 화면 (등록 폼, 목록, status 필터, Ingest/Extract 버튼, fetch_error와 MANUAL_TEXT 영역) | CC | page.tsx | 수동 E2E | T3.8 | todo |

### Session 4 — 추출·Claim Review (Day 5~6)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T4.1 | Anthropic 클라이언트 래퍼: prompts/*.md frontmatter 로드, 구조화 출력, workflow_runs 기록(tokens, latency_ms, cost_usd, prompt_version) | CC | src/lib/agents/client.ts | 고정 응답 mock 테스트 | T3.5 | todo |
| T4.2 | 호출 상한·비용 경보 (MAX_AGENT_CALLS_PER_SOURCE, COST_ALERT) | CC | client.ts | 테스트 14: 상한 초과 시 NEEDS_HUMAN | T4.1 | todo |
| T4.3 | Entity Parser 에이전트 | CC | entity_parser.ts | 픽스처에서 generation/trim 후보 | T4.1 | todo |
| T4.4 | Extractor: 청크 분할(40k/30k), Zod 검증, 재시도 ≤2, claims + claim_evidence 저장 | CC | extractor.ts | 픽스처 4편 → claim 생성, evidence ≥1 | T4.3 | todo |
| T4.5 | POST …/sources/{id}/extract, source EXTRACTED 전이 | CC | route.ts | 전이는 transition() 경유 테스트 | T4.4 | todo |
| T4.6 | PATCH /admin/claims/{id}, POST …/transition (APPROVED/REJECTED, HUMAN) | CC | route.ts | 수정 전후 workflow_runs 기록 | T4.5 | todo |
| T4.7 | /admin/claims?review= 화면 (컨텍스트, 인라인 수정, 승인/거부+사유, 일괄 승인) | CC | page.tsx | 수동 E2E | T4.6 | todo |
| T4.8 | 실제 소스 1개로 추출 품질 수동 확인 (수정률 기록 시작) | H | 메모 | 수정률 수치 1건 | T4.7 | todo |

### Session 5 — Fact Check·트림 매핑 (Day 7)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T5.1 | /admin/vehicles/{generation}: KR 트림 편집, 가격 이력 추가, verified_at 갱신 | CC | page.tsx, routes | 가격 이력 valid_to 자동 종료 | T3.3 | todo |
| T5.2 | FACT 검증 패널 → claim_verifications (VERIFIED/CONFLICT/UNVERIFIABLE) | CC | 동일 | 테스트 | T5.1 | todo |
| T5.3 | Matcher: reviewed_trim_candidate ↔ KR trims 후보 + confidence, < 0.85 → NEEDS_HUMAN | CC | matcher.ts | 테스트 | T4.3 | todo |
| T5.4 | KR 리뷰 self-mapping(SAME) 자동 생성 | CC | ingest 후처리 | 테스트 | T5.3 | todo |
| T5.5 | POST /admin/mappings (equivalence, delta_notes, 14축 applicability, CONFIRMED, review → MAPPED HUMAN) | CC | route.ts | CONFIRMED 매핑 14행 제약 테스트, MAPPED는 HUMAN만 | T5.3 | todo |
| T5.6 | /admin/mappings?review= 화면 (후보, 그리드, 확정) | CC | page.tsx | 픽스처 4편 MAPPED | T5.5 | todo |

### Session 6 — Consensus (Day 8)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T6.1 | packages/consensus: votes → snapshot rows, gini_v1, grade, insufficient(<3) | CC | index.ts | 단위 테스트 ≥10, gini 경계 0·1 | T2.6 | todo |
| T6.2 | 픽스처 votes와 기대 snapshot JSON (바이트 비교) | CC | fixtures/*.json | 두 번 실행 동일 | T6.1 | todo |
| T6.3 | scripts/recompute.ts + POST /admin/consensus/recompute (is_latest 갱신) | CC | scripts, route | DB에 snapshot 행 | T6.2 | todo |
| T6.4 | /admin/consensus/{generation} 미리보기 (원표, GLOBAL/KR, diff) | CC | page.tsx | 수동 E2E | T6.3 | todo |

### Session 7 — 공개 API·페이지 (Day 9~10)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T7.1 | 공개 GET 3개 (vehicles, consensus, compare) — v_* 뷰만, compare 파라미터 사전순 정규화 | CC | routes | 테스트: 테이블 직접 쿼리 없음(grep) | T6.3 | todo |
| T7.2 | preview_token 발급·검증 미들웨어, noindex, sitemap(PUBLISHED만) | CC | middleware, sitemap.ts | 테스트 10 | T7.1 | todo |
| T7.3 | /compare/{a}-vs-{b}: 가중치 7축 슬라이더(URL query), 축별 바, 이견 등급, KR 배지, 소스 수, verified_at, scope 토글, 역순 301 | CC | page.tsx, 컴포넌트 | 테스트 11·12 | T7.2 | todo |
| T7.4 | /cars/{brand}/{model} 허브 (KR 트림·가격·verified_at 배지, 요약, 강약점, 경쟁 링크) | CC | page.tsx | SSR 렌더 | T7.2 | todo |
| T7.5 | /cars/{brand}/{model}/global-reviews (14축, 리뷰어 표, 이견 분리) | CC | page.tsx | SSR 렌더 | T7.4 | todo |
| T7.6 | generateMetadata, BreadcrumbList JSON-LD, ISR revalidate 훅 | CC | 공통 | Lighthouse SEO 경고 0 | T7.5 | todo |

### Session 8 — Evidence drawer·Analytics (Day 11)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T8.1 | GET /api/v1/claims/{id}/evidence (v_claim_public) | CC | route | 응답에 excerpt 필드 없음 테스트 | T7.1 | todo |
| T8.2 | Evidence drawer 컴포넌트 (3개 공개 페이지 공용) | CC | 컴포넌트 | 수동 E2E | T8.1 | todo |
| T8.3 | POST /api/v1/events: 익명 세션 쿠키, rate limit(60/min IP, 300/h 세션), bot 필터, service role INSERT | CC | route, middleware | 429 테스트 | T3.5 | todo |
| T8.4 | 5개 이벤트 클라이언트 훅 (VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK) | CC | hooks | Playwright: 3행 기록 | T8.3 | todo |
| T8.5 | /privacy 정적 고지 | CC | page.tsx | 존재 | — | todo |

### Session 9 — Writer·게시 (Day 12)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T9.1 | Writer 에이전트 (prompts/writer.md, WriterOutput) | CC | writer.ts | 픽스처로 초안 생성 | T4.1, T6.3 | todo |
| T9.2 | scripts/validate-citations.ts (문장 단위 claim_ids/trim_ids) + lint-phrases 검사 | CC | scripts, lib | 테스트 8 | T9.1 | todo |
| T9.3 | POST /admin/contents → DRAFT (검증 실패 422), content_claims 기록 | CC | route | 테스트 | T9.2 | todo |
| T9.4 | POST /admin/approvals (entity_hash), /contents/{id}/transition | CC | routes | 테스트 4 | T2.4 | todo |
| T9.5 | POST /admin/publications (Idempotency-Key, SCHEDULED→PUBLISHED, revalidate) | CC | route | 중복 호출 1회만 게시 | T9.4 | todo |
| T9.6 | /admin/publish 보드 (11 상태, 미리보기, publish_gate_report, 승인 버튼 조건부 활성, 승인 이력) | CC | page.tsx | 게이트 미충족 시 버튼 비활성 | T9.5 | todo |
| T9.7 | Playwright E2E 1개: 픽스처→PUBLISHED→공개 URL 200+이벤트 | CC | tests/e2e | `pnpm e2e` 녹색 | T9.6 | todo |
| T9.8 | 빌드 산출물 service role 키 grep 테스트 (테스트 9) | CC | scripts/check-bundle.ts | 통과 | T9.7 | todo |

### Session 10 — 실제 데이터·배포 (Day 13~14)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T10.1 | 실제 소스 16개 등록·ingest·extract | H | DB | 모든 소스 EXTRACTED 또는 MANUAL_TEXT | T3.2, T9.7 | todo |
| T10.2 | claim 검수 (차량당 30~60), 수정률 기록 | H | DB, workflow_runs | 수정률 ≤30% | T10.1 | todo |
| T10.3 | 트림 매핑 확정, FACT 검증 | H | DB | 매핑 100%, FACT ≥70% | T10.2 | todo |
| T10.4 | consensus 재계산, Writer 초안, 검수, 승인 | H | DB | compare + 허브 2 + global 2 = 5 콘텐츠 APPROVED | T10.3 | todo |
| T10.5 | 진행 중 버그 수정만 (새 기능 금지) | CC | 커밋 | 테스트 녹색 유지 | T10.1 | todo |
| T10.6 | Vercel·Supabase 환경변수, 원격 마이그레이션 push 절차 README, scripts/report-human-time.sql | CC | README, scripts | 절차 문서화 | T10.5 | todo |
| T10.7 | 운영 배포, 게시, Search Console·서치어드바이저 사이트맵 제출 | H | 공개 URL | compare 페이지 PUBLISHED, 색인 요청 | T10.4, T10.6 | todo |
| T10.8 | 14일 Go/Pivot/No-Go 판정 (01_PRD §6) | H | 이 파일 §E | 판정 기록 | T10.7 | todo |

## E. 세션 로그
| 세션 | 날짜 | 상태 | 변경 요약 | 테스트 | 다음 |
|---|---|---|---|---|---|
| 0 | | todo | | | |

## F. 변경 이력 (태스크 추가·삭제 사유)
—
