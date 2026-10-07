# 10_IMPLEMENTATION_PLAN — 구현 로드맵 (태스크 번호 기준)

이 파일은 사람이 작성한 기준 로드맵이다. Claude Code는 Session 0에서 §A~§C를 채우고, 이후 매 세션 끝에 §D 태스크 상태와 §E 세션 로그를 갱신한다. 태스크 번호(`T<세션>.<순번>`)는 바꾸지 않는다. 새 태스크가 필요하면 해당 세션 끝 번호 뒤에 추가하고 사유를 적는다. docs/00~05가 이 파일보다 우선한다.

표기: 담당 `CC` = Claude Code, `H` = 사람. 상태는 `todo / doing / done / blocked`. 시간은 계획 추정치(사람 시간 기준이 아닌 세션 작업량)다.

> Session 0 산출물 안내: 티켓 00 §13의 A~J 항목은 이 파일의 기존 절 구조를 유지하면서 다음 위치에 있다.
> A 저장소 상태 → §A · B gap matrix → §B · D 마이그레이션 순서 → §C · C 파일 트리 → §G · E 세션 의존 그래프 → §H · F 테스트 매트릭스 → §I · G 사람 사전 준비 → §J · H DECISION_NEEDED → §K · I DOC_CONFLICT → §L · J 14일 V1 차단 위험 → §M

## A. Repository status (Session 0, 2026-10-02)

| 항목 | 상태 |
|---|---|
| git | 로컬 저장소 `master`, 커밋 2개(`a856a99` bootstrap, `12f1e07` line endings). **remote 없음**: "세션당 PR 1개" 규칙을 지키려면 GitHub 저장소가 필요함 |
| 문서 | CLAUDE.md, docs/00~05, docs/10(이 파일), README.md |
| 프롬프트 | prompts/entity_parser.md, extractor.md, writer.md (모두 v1.0.0). **matcher.md 없음**(§K D-12) |
| 세션 티켓 | prompts/sessions/00~10 (11개) |
| 시드 | supabase/seed/*.csv 10개. brands 5 · vehicles 5 · generations 3(g60, w214, c9) · segments 1 · markets 4 · state_transitions 34 · app_config 9행에 값이 있음. **trims_kr, trims_review_markets, sources는 헤더와 주석 템플릿만 있음** |
| 코드 | 없음. package.json, apps/, packages/, supabase/migrations/, supabase/config.toml, tests/ 모두 없음. `config/`는 빈 폴더 |
| .env.local | 생성됨. 8개 키 전부 빈 값(T0.2 미완) |
| `pnpm test` | package.json이 없어 건너뜀(스킬 규칙 §1-4) |
| 로컬 도구 | Node v24.18.0(NODE_VERSION = 24 LTS(Session 0 결정)와 일치) · pnpm 12.8.1 · Supabase CLI 2.119.0 · Docker 29.2.1 설치됨. 단 **Docker 데몬 미실행**이라 `supabase start`를 쓸 수 없음 |
| Claude 설정 | .claude/commands/session.md, review-report.md, .claude/skills/carlens-session/SKILL.md |

## B. Gap matrix (요구사항 → 구현 단위 → 태스크 → 검증)

현재 구현된 것은 없다. 모든 행의 상태는 "미구현"이다.

| 요구사항 출처 | 구현 단위 | 태스크 | 검증 |
|---|---|---|---|
| 02 §2 enum 21종 | `0001_enums.sql`, `packages/schemas/enums.ts` | T1.3, T2.1 | enums.test.ts(02 §2를 파싱해 비교) |
| 03 §4 ExtractorOutput / WriterOutput | `packages/schemas/agents.ts` | T1.4 | KR 축 dimension 거부, paraphrase 200자 초과 거부 |
| 03 §4 EntityParserOutput | `packages/schemas/agents.ts` | T1.4 | 형태 미확정(§L C-07) |
| 00 §3·§5, 05 §5 | `config/agents.ts`, `publish-gates.ts`, `lint-phrases.ts`, `analytics.ts` | T1.5 | 00_DECISIONS 값 일치, app_config 일치(T2.10) |
| 02 §3.1 차량·시장 마스터 | `0003_master.sql` | T2.1, T2.2 | 제약 위반 INSERT 실패 |
| 02 §3.2 source·claim 그래프 | `0004_sources_claims.sql` | T2.1, T2.2 | excerpt 200자 초과·OPINION polarity NULL 실패 |
| 02 §3.1 trim_mappings(14행 규칙) | `0005_mappings.sql` | T2.2, T5.5 | 13행으로 CONFIRMED 시도 시 실패 |
| 02 §3.3 콘텐츠·승인·행동 | `0006_contents.sql` | T2.1 | assets.rights_status ≠ OWN 실패 |
| 02 §6 전이표 | `0007_seed_static.sql`, state_transitions.csv | T2.3 | 34행, CSV와 동일 |
| 02 §5 transition(), content_hash() | `0008_functions.sql` | T2.4 | 릴리스 테스트 2·4, 전이표 순회 테스트 |
| 02 §7 RLS, 05 §9 | `0009_rls.sql` + `source-raw` 버킷 정책 | T2.5 | 릴리스 테스트 1 |
| 02 §4 뷰 5개 | `0010_views.sql` | T2.6, T2.7 | 릴리스 테스트 6·7, v_claim_public에 excerpt 컬럼 없음 |
| 02 §5 check_publish_gate | `0011_publish_gate.sql` | T2.8 | 릴리스 테스트 3·13 |
| 02 §8 시드 형식 | `scripts/seed.ts` | T3.3 | 시드 후 KR 트림 조회, 빈 가격 경고 |
| 04 §2 로그인·403 | proxy.ts, admin/layout.tsx | T3.4 | EDITOR 아니면 403 |
| CLAUDE.md 규칙 5, 03 §1 | `apps/web/src/lib/db/server.ts` + ESLint 규칙 | T3.5, T9.8 | lint 실패 테스트, 릴리스 테스트 9 |
| 01 §4 Source Inbox·Ingestion | routes, `src/lib/ingest/*` | T3.6~T3.9 | 409 중복, robots 불허 시 fallback |
| 03 §4 에이전트 상한·workflow_runs | `src/lib/agents/client.ts` | T4.1, T4.2 | 릴리스 테스트 14 |
| 03 §4 Entity Parser, Extractor | `entity_parser.ts`, `extractor.ts` | T4.3~T4.5 | mock 응답 → claim + evidence ≥1 |
| 04 Claim Review | `/admin/claims` | T4.6, T4.7 | 수정 전후 workflow_runs |
| 05 §2 FACT 검증 | `/admin/vehicles/{generation}`, verify route | T5.1, T5.2 | claim_verifications 행 |
| 05 §3 Matcher·매핑 | `matcher.ts`, `/admin/mappings` | T5.3~T5.6 | MAPPED는 HUMAN만, confidence 미달 NEEDS_HUMAN |
| 00 §4, 05 §4 consensus | `packages/consensus`, `scripts/recompute.ts` | T6.1~T6.4 | 릴리스 테스트 5, gini 경계 |
| 03 §2 공개 GET, 04 §1 공개 화면 | routes, 페이지 3종 | T7.1~T7.6 | 릴리스 테스트 10·11·12 |
| 04 Evidence drawer | `/api/v1/claims/{id}/evidence`, drawer | T8.1, T8.2 | 응답에 excerpt 없음 |
| 00 §8 analytics | `/api/v1/events`, 훅 | T8.3, T8.4 | 429, Playwright 3행 |
| 03 §4 Writer, 05 §5 | `writer.ts`, `scripts/validate-citations.ts` | T9.1~T9.3 | 릴리스 테스트 8 |
| 05 §6 승인·게시 | approvals, transition, publications routes, `/admin/publish` | T9.4~T9.6 | 릴리스 테스트 4·13, Idempotency |
| 01 §7 제품 동작 E2E | `tests/e2e` | T9.7 | `pnpm e2e` |
| 01 §6 Go/No-Go | `scripts/report-human-time.sql` | T10.6, T10.8 | 사람 판정 |

## C. 마이그레이션 순서 (Session 0 확정안)

기준안의 FK 순서 문제 때문에 순서를 바꿨다. 기준안대로라면 M2 `trims.verified_by`가 M5 `users`를 참조하고, M3 `claims.agent_run_id`가 M5 `workflow_runs`를 참조하며, M2 `trims.official_source_id`가 M3 `sources`를 참조한다. 그래서 `users`와 `workflow_runs`를 앞으로 옮기고, source를 가리키는 FK는 M4에서 `ALTER`로 추가한다. 테스트는 모두 `supabase/tests/*.sql`(pgTAP)로 작성하고 `pnpm db:test`로 실행한다.

| 순번 | 파일 | 체크포인트 | enum | 테이블 | 제약·트리거 | 인덱스 | 함수·뷰 | RLS | 테스트 |
|---|---|---|---|---|---|---|---|---|---|
| M1 | `0001_enums.sql` | 2A | 02 §2 전체 21종 | — | — | — | — | — | enum 값 목록 = 02 §2 |
| M2 | `0002_core.sql` | 2A | — | users(→auth.users), app_config(key PK, value text), markets, state_transitions, workflow_runs | users.app_role NN, state_transitions PK | workflow_runs (entity_type, entity_id, started_at), (status) | — | 활성화만(정책은 M9) | 테이블 존재 |
| M3 | `0003_master.sql` | 2A | — | brands, segments, vehicles, generations, trims, trim_price_history | UNIQUE 전부(02 §3.1), price CHECK(valid_to ≥ valid_from) | trims (generation_id, market_code), price (trim_id, valid_from DESC) | — | 활성화 | 제약 위반 INSERT 실패 |
| M4 | `0004_sources_claims.sql` | 2A | — | reviewers, sources, source_snapshots, reviews, claims, claim_evidence, claim_verifications; ALTER trims/trim_price_history에 source FK 추가 | url_hash UNIQUE, excerpt ≤200 CHECK 2개, intensity 1..3, confidence 0..1, polarity NN 트리거(OPINION/COMPARISON) | 02 §3.2 목록 전부 | polarity 트리거 함수 | 활성화 | 200자 초과·polarity NULL·중복 url_hash 실패 |
| M5 | `0005_mappings.sql` | 2A | — | trim_mappings, trim_mapping_dimensions | partial UNIQUE(CONFIRMED), confidence 0..1, CONFIRMED이면 14행 필수(DEFERRABLE 제약 트리거) | partial unique | 14행 검사 트리거 함수 | 활성화 | 13행 CONFIRMED 실패 |
| M6 | `0006_contents.sql` | 2A | — | contents, content_claims, assets, publications, approvals, analytics_events, consensus_snapshots | assets.rights_status = 'OWN', canonical_path UNIQUE, idempotency_key UNIQUE, snapshot UNIQUE 2개(partial is_latest 포함) | 02 §3.3 목록 전부 | — | 활성화 | OWN 외 자산 실패, is_latest 중복 실패 |
| M7 | `0007_seed_static.sql` | 2B | — | (데이터) state_transitions 34행, app_config 9행, markets 4행 | CSV와 같은 값 | — | — | — | 행 수, CSV 비교 |
| M8 | `0008_functions.sql` | 2B | — | — | — | — | content_hash(), transition() (SECURITY DEFINER, 거부 시도도 workflow_runs에 기록) | 함수 EXECUTE 권한: service_role·authenticated | 릴리스 테스트 2·4(일부), 전이표 순회(허용 34 + 비허용 조합) |
| M9 | `0009_rls.sql` | 2B | — | storage 버킷 `source-raw`(private) | — | — | is_editor()/is_admin() helper | anon: 테이블 전부 거부 · EDITOR: 02 §7 테이블 SELECT/INSERT/UPDATE(상태 컬럼 UPDATE는 트리거로 차단) · ADMIN: 전체 + approvals INSERT · 버킷: service_role만 | 릴리스 테스트 1, EDITOR approvals INSERT 실패 |
| M10 | `0010_views.sql` | 2C | — | — | — | — | review_dimension_votes, v_vehicle_hub, v_consensus_latest, v_compare, v_claim_public (`security_invoker` 여부는 C-06 해결 후 결정) | anon: v_*만 SELECT | 릴리스 테스트 6·7, excerpt 컬럼 부재 |
| M11 | `0011_publish_gate.sql` | 2C | — | — | — | — | check_publish_gate(), publish_gate_report() (app_config에서 임계값 조회) | EXECUTE: service_role·authenticated | 릴리스 테스트 3·13, 게이트 항목별 실패 사유 |

- transition()은 PUBLISHED 시점에 check_publish_gate()를 호출한다. plpgsql은 실행 시점에 바인딩되므로 M8이 M11보다 먼저 와도 된다. 단 M11 전에는 PUBLISHED 테스트를 돌리지 않는다.
- 시드 역할 분담: 정적 시드 3종(state_transitions, app_config, markets)은 M7 마이그레이션이 정본이다. `scripts/seed.ts`(T3.3)는 이 3종을 쓰지 않고, DB와 CSV가 같은지만 검사한다. 차량 마스터·트림·소스는 seed.ts만 넣는다.
- 기준안 대비 변경 사항은 §F에 적었다.

## D. 태스크 로드맵

### Session 0 — 계획 (Day 1, Plan Mode)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T0.1 | 저장소 번들 배치·커밋, .env.local 작성 | H | git 초기 커밋 | CLAUDE.md, docs/00~05, prompts/, supabase/seed/, .claude/ 존재 | — | done (a856a99, 12f1e07. .env.local은 빈 값으로 생성) |
| T0.2 | Supabase·Anthropic·Vercel 계정과 키 확보 | H | .env.local | 환경변수 8개 값 존재 | — | todo |
| T0.3 | 로컬 도구 설치 (Node 24, pnpm, Supabase CLI, Docker) | H | — | `supabase start` 성공 | — | blocked (Node 24 설치됨, Docker 데몬 미실행) |
| T0.4 | `/session 0` 실행 — 저장소·docs 분석, §A·§B 작성 | CC | 이 파일 §A, §B | gap matrix에 docs 섹션별 구현 단위 매핑 | T0.1 | done |
| T0.5 | 마이그레이션 순서 확정, 테스트 매트릭스, 위험 목록 | CC | §C 확정, 테스트 매트릭스, DECISION_NEEDED/DOC_CONFLICT 목록 | 사람이 읽고 승인 가능한 상태 | T0.4 | done (사람 승인 대기) |
| T0.6 | DECISION_NEEDED 처리 → 00_DECISIONS.md 갱신 | H | 00_DECISIONS.md | 미결 0 또는 "의도적 미결"로 표기 | T0.5 | todo (§K 21건, §L 12건. Session 1 전에 필요한 것: §K S1 표시) |

### Session 1 — 스캐폴드·도메인 타입 (Day 1~2)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T1.1 | pnpm 모노레포 스캐폴드 (apps/web, packages/schemas, packages/consensus) | CC | package.json, pnpm-workspace.yaml, tsconfig strict | `pnpm install`, `pnpm -r typecheck` 통과 | T0.6 | done |
| T1.2 | Next.js App Router + Tailwind 초기화, 빈 레이아웃 | CC | apps/web | `pnpm dev` 기동 | T1.1 | done (`next build` 성공, `next dev` → GET / 200) |
| T1.3 | Zod enum 21종 (02_DATA_MODEL §2와 1:1) + 동등성 테스트 (Session 0 정정: 기준안 "12종"은 오기, §F) | CC | packages/schemas/enums.ts, enums.test.ts | 테스트가 enum 값 목록을 02_DATA_MODEL에서 파싱해 비교 | T1.1 | done |
| T1.4 | ExtractorOutput, WriterOutput, EntityParserOutput Zod | CC | packages/schemas/agents.ts | KR 축 4개 입력 시 Zod 거부 테스트 | T1.3 | done (KR 축 4개 거부 + 길이·범위 거부 테스트) |
| T1.5 | config/agents.ts, publish-gates.ts, analytics.ts, lint-phrases.ts | CC | config/*.ts | 값이 00_DECISIONS와 일치(수동 확인 + 주석에 key 명시) | T1.3 | done (00_DECISIONS 표를 파싱해 비교하는 자동 테스트 포함. MIN_FACT_VERIFIED_RATIO는 0.70만 반영, '30일부터 0.80'은 §K D-10 결정 대기) |
| T1.6 | packages/consensus 골격 + 픽스처 자리 | CC | index.ts(throw not implemented), fixtures/ | 빌드 통과 | T1.1 | done |
| T1.7 | synthetic 리뷰 4편 (en 2, ko 2), 리뷰어·매체 가상, 트림명만 실제 | CC | tests/fixtures/synthetic/*.md | 파일명·frontmatter에 synthetic 표기 | T1.1 | done |
| T1.8 | Vitest 설정, `pnpm test` 스크립트, CI 없이 로컬만 | CC | vitest.config.ts | `pnpm test` 녹색 | T1.3 | done (64 tests) |

### Session 2 — 스키마·RLS·전이 함수·뷰 (Day 2, PR 1개, 체크포인트 3개)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T2.1 | [2A] Supabase 프로젝트 init, M1~M5 마이그레이션 | CC | supabase/migrations/0001~0005 | `pnpm db:reset` 통과 | T1.8 | done |
| T2.2 | [2A] 체크 제약·인덱스·트리거(claims.polarity NN for OPINION/COMPARISON, original_excerpt ≤200, assets.rights_status=OWN) | CC | 동일 파일 | 제약 위반 INSERT가 실패하는 SQL 테스트 | T2.1 | done |
| T2.3 | [2B] M9 정적 시드(state_transitions 34행, app_config, markets) | CC | 0009 | 행 수 테스트 | T2.1 | done |
| T2.4 | [2B] content_hash(), transition() (전이표 조회, APPROVED는 HUMAN+approvals 해시, PUBLISHED는 게이트) | CC | 0006 | 테스트 (b)(c)(d)(e) | T2.3 | done |
| T2.5 | [2B] RLS 정책 M7 + users 테이블 ↔ auth.users 연결 | CC | 0007 | 테스트 (a): anon은 v_* 외 SELECT 불가 | T2.4 | done |
| T2.6 | [2C] review_dimension_votes 뷰 (다수결, 동률 NEU, applicability 조인) | CC | 0008 | 뷰 결과 테스트 (SQL 픽스처) | T2.2 | done |
| T2.7 | [2C] v_vehicle_hub, v_consensus_latest, v_compare, v_claim_public | CC | 0008 | v_claim_public에 excerpt 컬럼 없음 테스트 | T2.6 | done |
| T2.8 | [2C] check_publish_gate(), publish_gate_report() | CC | 0006 | 테스트 (f): evidence 없는 claim 포함 시 false + 사유 | T2.4, T2.7 | done |
| T2.9 | `pnpm db:types` 타입 생성, DB 테스트 러너 스크립트 | CC | src/types/supabase.ts, supabase/tests/*.sql | `pnpm test` + `pnpm db:test` 녹색 | T2.8 | done |
| T2.10 | app_config(DB) ↔ config/publish-gates.ts ↔ app_config.csv 값 일치 테스트 (Session 0 추가, §F) | CC | tests/config-parity.test.ts | 세 값이 다르면 실패 | T2.3, T1.5 | done (DB 대신 0007 SQL·CSV·config를 정적 파싱해 비교) |
| T2.11 | 사용자 JWT 모사 SQL 테스트 헬퍼 (Session 2 전 결정으로 추가, §F) | CC | tests/helpers (pgTAP에서 role·request.jwt.claims 설정) | 헬퍼로 authenticated·service_role 호출을 재현 | T2.4 | done |
| T2.12 | role × actor 4종 테스트 (D-22) | CC | supabase/tests/*.sql | service_role+HUMAN 실패, authenticated+SYSTEM/SERVICE_AGENT 실패, authenticated+HUMAN+타인 id 실패, 정상 성공 | T2.11 | done |

### Session 3 — 시드·Source Inbox·Ingestion (Day 3~4)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T3.1 | trims_kr.csv 실제 값 입력 (G60, W214 KR 트림·가격·공식 URL; 기준 D-33·D-35·D-36·D-37) | H | supabase/seed/trims_kr.csv | 빈 가격 행 0 | — | todo |
| T3.2 | sources.csv 16개 URL 입력 (차량당 텍스트 6 + 영상 2, 국가 2+) | H | supabase/seed/sources.csv | 16행 | — | todo |
| T3.3 | scripts/seed.ts (CSV → brands·segments·vehicles·generations·trims·trim_price_history·OFFICIAL sources(D-14), 주석 행 무시, 빈 가격은 trim만 넣고 경고(D-33). state_transitions·app_config·markets는 쓰지 않고 0007과 일치 검사만(C-15)) | CC | scripts/seed.ts, `pnpm seed` | 시드 후 G60/W214 KR 트림 조회 | T2.9 | done (S3: scripts/seed.ts, `pnpm seed`. 0007 대조, 빈 가격 경고, OFFICIAL 소스 D-14, 원격은 --allow-remote 없으면 거부) |
| T3.4 | Supabase Auth 매직링크 로그인, /admin 요청 가드(app_role 확인, Next 16 proxy.ts) | CC | apps/web/src/app/admin/layout.tsx, proxy.ts | EDITOR 아니면 403 테스트 | T2.5 | done (S3: 매직링크 + proxy.ts. 로그아웃 상태 /login·401, 역할 없음 403. E2E) |
| T3.5 | 서버 전용 DB 클라이언트 `src/lib/db/server.ts` + service role import 금지 lint | CC | server.ts, eslint rule | 다른 경로 import 시 lint 실패 | T3.4 | done (S3: server.ts. eslint 대신 tests/guard-service-role.test.ts가 소스를 검사 — §F) |
| T3.6 | POST /api/v1/admin/sources (url_hash 중복 409) | CC | route.ts | 테스트 | T3.5 | done (S3: 201 / 중복 409 DUPLICATE_URL / RLS 403) |
| T3.7 | Ingestor: ARTICLE fetch(robots 준수, 1회) → 본문 정제 → Storage `source-raw` → source_snapshots → reviews 행; 실패 시 fetch_error + fallback | CC | src/lib/ingest/*.ts, POST …/ingest | 로컬 정적 파일 URL로 INGESTED; robots 불허 → LINK_ONLY | T3.6 | done (S3: robots → 1회 fetch → 문단 → source-raw → snapshot → review. 실패 시 fetch_error + MANUAL_TEXT, robots 불허는 "LINK_ONLY 권장" 표시만(C-04)) |
| T3.8 | MANUAL_NOTE / MANUAL_TEXT 입력 경로 | CC | 동일 | 텍스트 입력 → INGESTED | T3.7 | done (S3: MANUAL_NOTE·MANUAL_TEXT, 실패한 ARTICLE에 본문 붙여 넣기) |
| T3.9 | /admin/sources 화면 (등록 폼, 목록, status 필터, Ingest/Extract 버튼, fetch_error와 MANUAL_TEXT 영역) | CC | page.tsx | 수동 E2E | T3.8 | done (S3: 등록·목록·상태 필터·권리 확인·Ingest·MANUAL_TEXT 칸. Extract는 S4라 비활성. E2E) |
| T3.10 | transition() 서버 래퍼: 예외 포착 후 별도 트랜잭션으로 workflow_runs DENIED 기록 + 테스트 (C-13, §F) | CC | src/lib/db/transition.ts | 거부된 전이마다 DENIED 행 1개 | T3.5 | done (S3: src/lib/db/transition.ts, 거부 시 DENIED 1행. DB 테스트) |
| T3.11 | 사용자 세션 DB 클라이언트 (D-22: 사람 전이는 사용자 JWT로 호출, service role 클라이언트와 분리) | CC | src/lib/db/user.ts | 사람 전이가 service role 클라이언트를 쓰지 않음(테스트) | T3.4 | done (S3: src/lib/db/user.ts. 사람 전이는 사용자 JWT, service 클라이언트로 HUMAN 시도 시 FORBIDDEN. DB 테스트) |

### Session 4 — 추출·Claim Review (Day 5~6)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T4.1 | Anthropic 클라이언트 래퍼: prompts/*.md frontmatter 로드, 구조화 출력, workflow_runs 기록(tokens, latency_ms, cost_usd, prompt_version) | CC | src/lib/agents/client.ts | 고정 응답 mock 테스트 | T3.5 | done (S4: src/lib/agents/{prompts,llm,client}.ts. fetch 기반 Messages API, frontmatter version, workflow_runs에 tokens·latency·cost·prompt_version. 고정 응답 mock 테스트) |
| T4.2 | 호출 상한·비용 경보 (MAX_AGENT_CALLS_PER_SOURCE, COST_ALERT) | CC | client.ts | 테스트 14: 상한 초과 시 NEEDS_HUMAN | T4.1 | done (S4: 호출 전 소스별 호출 수·비용 확인, 상한이면 호출 없이 NEEDS_HUMAN(테스트 14), 비용 초과는 metrics.cost_alert, 단가는 config/model-pricing.ts(D-11)) |
| T4.3 | Entity Parser 에이전트 | CC | entity_parser.ts | 픽스처에서 generation/trim 후보 | T4.1 | done (S4: generation 코드 일치 시 review.generation_id, 신뢰도 < 0.85면 NEEDS_HUMAN, 트림 후보는 reviews.test_conditions.reviewed_trim_candidate) |
| T4.4 | Extractor: 청크 분할(40k/30k), Zod 검증, 재시도 ≤2, claims + claim_evidence 저장 | CC | extractor.ts | 픽스처 4편 → claim 생성, evidence ≥1 | T4.3 | done (S4: 40k 이하 1회, 넘으면 문단 경계 30k 청크·청크 3개 초과는 호출 없이 NEEDS_HUMAN(D-13), 재시도 ≤2, KR 축 Zod 거부, evidence 문단 번호 검증) |
| T4.5 | POST …/sources/{id}/extract, source EXTRACTED 전이 | CC | route.ts | 전이는 transition() 경유 테스트 | T4.4 | done (S4: transition() SERVICE_AGENT로 INGESTED→EXTRACTED. 키 없으면 503 LLM_NOT_CONFIGURED) |
| T4.6 | PATCH /admin/claims/{id}, POST …/transition (APPROVED/REJECTED, HUMAN) | CC | route.ts | 수정 전후 workflow_runs 기록 | T4.5 | done (S4: PATCH는 사용자 클라이언트, 수정 전후 workflow_runs CLAIM_EDIT. 승인 후 수정은 CLAIM_IMMUTABLE) |
| T4.7 | /admin/claims?review= 화면 (컨텍스트, 인라인 수정, 승인/거부+사유, 일괄 승인) | CC | page.tsx | 수동 E2E | T4.6 | done (S4: 컨텍스트·인라인 수정·승인·거부(사유 필수)·일괄 승인·근거 문단. E2E) |
| T4.8 | 실제 소스 1개로 추출 품질 수동 확인 (수정률 기록 시작) | H | 메모 | 수정률 수치 1건 | T4.7 | todo |

### Session 5 — Fact Check·트림 매핑 (Day 7)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T5.1 | /admin/vehicles/{generation}: KR 트림 편집, 가격 이력 추가, verified_at 갱신 | CC | page.tsx, routes | 가격 이력 valid_to 자동 종료 | T3.3 | done (S5: /admin/vehicles/{generation}. KR 트림 추가·수정, 가격 추가 시 열린 행을 하루 전으로 종료, "오늘 확인함" → verified_at·verified_by. 30일 초과는 "확인 필요") |
| T5.2 | FACT 검증 패널 → claim_verifications (VERIFIED/CONFLICT/UNVERIFIABLE) | CC | 동일 | 테스트 | T5.1 | done (S5: FACT만, 결과·방법·근거 출처·메모, 추가 전용(D-26). 공식 문서로 VERIFIED는 근거 출처 필수) |
| T5.3 | Matcher: reviewed_trim_candidate ↔ KR trims 후보 + confidence, < 0.85 → NEEDS_HUMAN | CC | matcher.ts | 테스트 | T4.3 | done (S5: matcher.ts 코드만(D-12). 모델 토큰·구동·패키지 점수, 동점은 나눔, < 0.85 → NEEDS_HUMAN. Extract 직후 자동 실행 + 목록의 "매처 실행") |
| T5.4 | KR 리뷰 self-mapping(SAME) 자동 생성 | CC | ingest 후처리 | 테스트 | T5.3 | done (S5: KR 리뷰는 매처에서 SAME PROPOSED + 14축 APPLICABLE(D-15), 같은 트림에 CONFIRMED가 있으면 재사용) |
| T5.5 | POST /admin/mappings (equivalence, delta_notes, 14축 applicability, CONFIRMED, review → MAPPED HUMAN) | CC | route.ts | CONFIRMED 매핑 14행 제약 테스트, MAPPED는 HUMAN만 | T5.3 | done (S5: PROPOSED → 14행 → CONFIRMED 순서(지연 트리거), 리뷰 트림 없으면 사람이 리뷰 표기대로 생성, SAME 아니면 차이 메모 필수, MAPPED는 HUMAN(사용자 클라이언트)) |
| T5.6 | /admin/mappings?review= 화면 (후보, 그리드, 확정) | CC | page.tsx | 픽스처 4편 MAPPED | T5.5 | done (S5: 후보·점수, 관계, 차이 메모, 14축 그리드(SAME이면 전부 적용 기본). E2E와 DB 테스트에서 픽스처 4편 MAPPED) |

### Session 6 — Consensus (Day 8)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T6.1 | packages/consensus: votes → snapshot rows, gini_v1, grade, insufficient(<3) | CC | index.ts | 단위 테스트 ≥10, gini 경계 0·1 | T2.6 | done (S6: computeSnapshots, gini_v1 정수 분수로 계산 후 4자리·2자리 반올림(D-06), KR은 APPLICABLE·PARTIAL만, insufficient(<3), trim_split·trimExplained(D-21). 단위 테스트 15) |
| T6.2 | 픽스처 votes와 기대 snapshot JSON (바이트 비교) | CC | fixtures/*.json | 두 번 실행 동일 | T6.1 | done (S6: fixtures/votes-basic.json → expected-basic.json 바이트 비교, 입력 순서를 바꿔도 같은 바이트) |
| T6.3 | scripts/recompute.ts + POST /admin/consensus/recompute (is_latest 갱신) | CC | scripts, route | DB에 snapshot 행 | T6.2 | done (S6: packages/consensus/src/recompute.ts + scripts/recompute.ts(`pnpm recompute`) + POST /api/v1/admin/consensus/recompute(ADMIN). 0014 replace_consensus_snapshots로 is_latest 원자적 교체) |
| T6.4 | /admin/consensus/{generation} 미리보기 (원표, GLOBAL/KR, diff) | CC | page.tsx | 수동 E2E | T6.3 | done (S6: /admin/consensus/{generation}: GLOBAL/KR 막대·이견 등급·데이터 부족, 원표(미매핑·해외·일부 표시), 이전 계산과 비교, 재계산은 ADMIN. E2E) |

### Session 7 — 공개 API·페이지 (Day 9~10)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T7.1 | 공개 GET 3개 (vehicles, consensus, compare) — v_* 뷰만, compare 파라미터 사전순 정규화 | CC | routes | 테스트: 테이블 직접 쿼리 없음(grep) | T6.3 | done (S7: GET vehicles·generations/{slug}/consensus·compare, anon 키·v_* 뷰만, compare는 사전순 정규화. G6 검사 테스트(변수 뷰 이름 포함)) |
| T7.2 | preview_token 발급·검증 미들웨어, noindex, sitemap(PUBLISHED만) | CC | middleware, sitemap.ts | 테스트 10 | T7.1 | done (S7: D-19 HMAC 토큰(7일, sha256 저장으로 재발급 시 이전 링크 무효), proxy가 ?preview=를 /preview/*로 rewrite + X-Robots-Tag noindex, v_*_preview(service_role 전용, 0015), sitemap은 v_published_contents만. 테스트 10) |
| T7.3 | /compare/{a}-vs-{b}: 가중치 7축 슬라이더(URL query), 축별 바, 이견 등급, KR 배지, 소스 수, verified_at, scope 토글, 역순 301 | CC | page.tsx, 컴포넌트 | 테스트 11·12 | T7.2 | done (S7: 7축 슬라이더(URL w), 범위 토글(URL scope, KR 데이터 없으면 전체로 시작), 축별 절대 수 막대, 이견 등급·지수, KR 배지(D-20), 출처 수, 마지막 검증일, 갈림 상위 3, KR delta 표, 역순 301(proxy). 테스트 11·12) |
| T7.4 | /cars/{brand}/{model} 허브 (KR 트림·가격·verified_at 배지, 요약, 강약점, 경쟁 링크) | CC | page.tsx | SSR 렌더 | T7.2 | done (S7: KR 트림·가격·확인 배지(30일), KR 기준 요약 막대, 가장 모인/갈린 항목, 긍정·아쉬운 항목 상위 3 + 대표 claim·출처, 경쟁 비교 링크) |
| T7.5 | /cars/{brand}/{model}/global-reviews (14축, 리뷰어 표, 이견 분리) | CC | page.tsx | SSR 렌더 | T7.4 | done (S7: 14축 범위 토글, 리뷰 출처 표(매체·국가·리뷰 트림·관계·원문), 이견과 "트림 차이로 설명되는 이견"(D-21) 분리) |
| T7.6 | generateMetadata, BreadcrumbList JSON-LD, ISR revalidate 훅 | CC | 공통 | Lighthouse SEO 경고 0 | T7.5 | done (S7: generateMetadata(title·description·canonical·OG), BreadcrumbList JSON-LD, ISR revalidate 3600 + revalidateContent() 훅(S9 게시에서 호출), robots.txt. Lighthouse는 미설치로 미실행 — 같은 SEO 항목을 E2E로 검사) |

### Session 8 — Evidence drawer·Analytics (Day 11)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T8.1 | GET /api/v1/claims/{id}/evidence (v_claim_public) | CC | route | 응답에 excerpt 필드 없음 테스트 | T7.1 | done (S8: v_claim_public만, 응답에 original_excerpt·excerpt 없음 테스트, 없는 claim 404) |
| T8.2 | Evidence drawer 컴포넌트 (3개 공개 페이지 공용) | CC | 컴포넌트 | 수동 E2E | T8.1 | done (S8: 축 → 근거 서랍(dialog), claim 열면 리뷰 트림·매핑·위치·원문 링크. compare·허브·global 공용. 원문 미표시) |
| T8.3 | POST /api/v1/events: 익명 세션 쿠키, rate limit(60/min IP, 300/h 세션), bot 필터, service role INSERT | CC | route, middleware | 429 테스트 | T3.5 | done (S8: 익명 세션 쿠키 cl_sid 1년(페이지 응답에서 먼저 발급), bot UA 무시(204), IP 60/min·세션 300/h는 0016 event_rate_check(해시만, 2시간 보관, D-18), service role INSERT. 429 테스트) |
| T8.4 | 5개 이벤트 클라이언트 훅 (VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK) | CC | hooks | Playwright: 3행 기록 | T8.3 | done (S8: VIEW(페이지당 1), WEIGHT_CHANGE(400ms 정착 후 1건, from/to), CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK(공식 가격표). 미리보기에서는 보내지 않음. E2E: 3행+VIEW) |
| T8.5 | /privacy 정적 고지 | CC | page.tsx | 존재 | — | done (S8: /privacy 정적 고지, 공개 페이지 바닥글 링크) |

### Session 9 — Writer·게시 (Day 12)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T9.1 | Writer 에이전트 (prompts/writer.md, WriterOutput) | CC | writer.ts | 픽스처로 초안 생성 | T4.1, T6.3 | done (S9: lib/agents/writer.ts. 입력은 *_preview 뷰에서 APPROVED claim·합의·KR 트림·트림 차이. FACT는 최신 검증 VERIFIED만. callAgent(job WRITE, entity content), workflow_runs 기록) |
| T9.2 | scripts/validate-citations.ts (문장 단위 claim_ids/trim_ids) + lint-phrases 검사 | CC | scripts, lib | 테스트 8 | T9.1 | done (S9: packages/schemas citations.ts(문장 분리, UNCITED·UNKNOWN_ID·LINT_PHRASE·SCORE_WORD 등) + scripts/validate-citations.ts(파일 또는 --content). non-SAME claim 인용 시 kr_delta 섹션 요구. 테스트 8) |
| T9.3 | POST /admin/contents → DRAFT (검증 실패 422), content_claims 기록 | CC | route | 테스트 | T9.2 | done (S9: POST /api/v1/admin/contents. IDEA→INGESTED(SYSTEM)→DRAFT(SERVICE_AGENT). 검증 실패 422 + WRITE_VALIDATE FAILED 기록, 본문·content_claims 저장 안 함. LLM 미설정 503) |
| T9.4 | POST /admin/approvals (entity_hash), /contents/{id}/transition | CC | routes | 테스트 4 | T2.4 | done (S9: POST /approvals(ADMIN, content_hash 기록, 승인 제외 게이트 통과 + REVIEW_REQUIRED만), /contents/{id}/transition(DRAFT→FACT_CHECK는 인용 재검사 후 SYSTEM, 나머지 HUMAN). 테스트 4: 승인 후 본문 변경 → APPROVAL_HASH:HASH_MISMATCH로 게시 실패) |
| T9.5 | POST /admin/publications (Idempotency-Key, SCHEDULED→PUBLISHED, revalidate) | CC | route | 중복 호출 1회만 게시 | T9.4 | done (S9: POST /publications(ADMIN, Idempotency-Key 필수). SCHEDULED 전에 전체 게이트 확인, 실패 시 publications FAILED + DENIED 기록, APPROVED 유지. 같은 키 두 번 → 1회만 게시. 성공 시 revalidate) |
| T9.6 | /admin/publish 보드 (11 상태, 미리보기, publish_gate_report, 승인 버튼 조건부 활성, 승인 이력) | CC | page.tsx | 게이트 미충족 시 버튼 비활성 | T9.5 | done (S9: /admin/publish. 데스크톱 11열·모바일 상태별 목록, 카드(유형·세대·버전), 상세(해시·경로·게이트 항목별 사유·승인 이력·작업 기록), 미리보기 링크, 전이 버튼, 승인 버튼은 ADMIN+REVIEW_REQUIRED+승인 제외 게이트 통과일 때만) |
| T9.7 | Playwright E2E 1개: 픽스처→PUBLISHED→공개 URL 200+이벤트 | CC | tests/e2e | `pnpm e2e` 녹색 | T9.6 | done (S9: tests/e2e/s09-publish.spec.ts. 격리 SYNTHETIC 세대, 픽스처 8개→추출→claim 승인→매처/매핑→FACT 검증→재계산→Writer 초안(mock)→UI 전이·승인·게시→공개 URL 200·VIEW·sitemap. EDITOR 403) |
| T9.8 | 빌드 산출물 service role 키 grep 테스트 (테스트 9) | CC | scripts/check-bundle.ts | 통과 | T9.7 | done (S9: scripts/check-bundle.ts, `pnpm check:bundle`. .next/static에서 키 값·JWT 서명부·변수명 검사. 심은 카나리로 검출 확인 후 제거) |

### Session 10 — 실제 데이터·배포 (Day 13~14)
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T10.1 | 실제 소스 16개 등록·ingest·extract | H | DB | 모든 소스 EXTRACTED 또는 MANUAL_TEXT | T3.2, T9.7 | todo |
| T10.2 | claim 검수 (차량당 30~60), 수정률 기록 | H | DB, workflow_runs | 수정률 ≤30% | T10.1 | todo |
| T10.3 | 트림 매핑 확정, FACT 검증 | H | DB | 매핑 100%, FACT ≥70% | T10.2 | todo |
| T10.4 | consensus 재계산, Writer 초안, 검수, 승인 | H | DB | compare + 허브 2 + global 2 = 5 콘텐츠 APPROVED | T10.3 | todo |
| T10.5 | 진행 중 버그 수정만 (새 기능 금지) | CC | 커밋 | 테스트 녹색 유지 | T10.1 | 진행 중 (S10 CC: 실제 데이터 작업 전. push 절차 리허설에서 타입 파일이 0014~0016 이후 갱신되지 않은 것을 발견해 재생성. push 전 권한 점검에서 review_dimension_votes(소유자 권한 뷰)를 역할 없는 로그인 사용자도 읽을 수 있는 것을 발견 → 0017 revoke + pgTAP 120. 실데이터 버그는 사람이 진행하면서 보고 → 이 행에 누적) |
| T10.6 | Vercel·Supabase 환경변수, 원격 마이그레이션 push 절차 README, scripts/report-human-time.sql | CC | README, scripts | 절차 문서화 | T10.5 | done (S10: README "배포 체크리스트" 1~5절(환경변수 표, Supabase 대시보드 설정·편집자 권한 SQL, push 9단계, 게시 후 확인, 운영 SQL), scripts/report-human-time.sql(D-78, SELECT만) + tests/db/human-time.db.test.ts, 이벤트 보관은 수동 DELETE(D-79). 로컬에서 1~6단계 실행 확인) |
| T10.7 | 운영 배포, 게시, Search Console·서치어드바이저 사이트맵 제출 | H | 공개 URL | compare 페이지 PUBLISHED, 색인 요청 | T10.4, T10.6 | todo |
| T10.8 | 14일 Go/Pivot/No-Go 판정 (01_PRD §6) | H | 이 파일 §E | 판정 기록 | T10.7 | todo |

### 보류 — 지금 구현 금지
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T-L1 | Lovable 스파이크: 공개 비교 페이지 1개를 Lovable(TanStack Start, SSR)로 만들어 SSR 출력·메타·sitemap·JSON-LD·301·재검증(ISR 대체 가능 여부) 확인 (D-27) | CC + H | 스파이크 보고서, 공개 사이트 이전 여부 결정(D-xx) | 30일 게이트 통과 후에만 착수. 로컬 또는 별도 스테이징 Supabase에서만, 운영 프로젝트 공유 금지 | 30일 Go 판정 | blocked (30일 게이트 대기) |

#### E-track (행사 실험, Phase 2+, D-38~D-41) — V1 범위 밖, experiments/event-1007/ 에만
| # | 태스크 | 담당 | 산출물 | 완료 조건 | 의존 | 상태 |
|---|---|---|---|---|---|---|
| T-E1 | 실험 결정 기록 + 데이터(cars.json 8행, trims_preview.json BMW 13·벤츠 9행) | CC | docs/00 D-38~D-41, experiments/event-1007/data/*.json | 가격은 D-41 공식 가격표 값만, 이미지 null | — | done |
| T-E2 | 참조 구현(단일 HTML, 빌드 없음) + Playwright 스크린샷·동작 테스트 | CC | experiments/event-1007/reference/ | 1280·390에서 가로 스크롤 없음, 칩 필터·보고 싶어요 테스트 통과, 서버 전송 없음 | T-E1 | done |
| T-E3 | Lovable 프롬프트 팩(첫 프롬프트, 후속 5, 대체 2, 2시간 진행표, 선택 백엔드 안) | CC | experiments/event-1007/lovable/*.md | D-27·D-40 규칙 반영(운영 Supabase 미공유, service-role 미사용) | T-E1 | done (r2: 참조 화면 전 섹션 + 목업 비교 5라운드, Playwright 19/19 / r3: D-44~D-47 반영, 카드 10개, 참고 의견·이미지 렌더링, Playwright 22/22 / r4: D-48·D-49 반영, 한글 표기, 외부 URL 이미지 차단, 동률 출처 N 제외, Playwright 24/24 / r5: D-50 초안 흐름(validate:reviews, set-checked), 초안 실데이터 화면 점검 3라운드, Playwright 32/32 / r7: D-52 audit-url 블랙박스 검사기(reference FAIL 0, FIXTURE 3종 FAIL), build-lovable-bundle(--split), Playwright 47/47 / r8: D-53 백업 단일 HTML(build-backup), 선택 백엔드 SQL(정적 검사 통과, 실행 확인 미실행), event_day_kit, Playwright 55/55 / r9: "보고 싶어요"·서버 집계 범위(coming_soon만) 문서 명시, 집계 slug 일치 단언 추가, Playwright 56/56 / r10: D-54~D-58 사진 6장(human_checked:false)·근거 경로 패널·source_country·가격 사다리·카드뉴스·시연 섹션, 후기 대조 전 audit FAIL, Playwright 73/73 / r11: D-61~D-65 구경 띠·상세 패널·다음 차·나의 차고·가격대로 구경·이벤트 이름(전송 없음), audit 구경 띠 검사 추가, Playwright 90/90 / r12: D-66 준비중 8개 차종 공식 트림 56행(BMW 가격표·포르쉐·볼보·렉서스 홈페이지·사용자 제공 랜드로버 가격표), 사다리 차종 선택, Playwright 95/95 / r13: D-67 사진 우선 구경(10개 차종 Commons 사진 30장, 갤러리, 띠 먼저·필터 아래·가격 접기), 다채널 수집·크롤링 검토 문서, Playwright 98/98 / r14: D-70~D-74 전문가 코멘트 카드(확인된 유튜브 행만, 재서술·고정 순서·빈 섹션 숨김)·근거 패널 연결·카드뉴스 6번째 장·AI 요약 표기·관계 공개 문구, Playwright 116/116 / r15: D-75 리허설 모드(확인 후기 0건이면 후기 의존 구역을 숨기고 안내 한 곳, audit WARN·누출 FAIL, 번들·백업·카드뉴스 같은 규칙), D-76 사진 확인표·set-photo-checked·Lovable 사진 묶음, D-77 요약 표기(도구 없으면 직접 정리), rehearsal_1_checklist.md, Playwright 138/138) |
| T-E4 | 리허설 1회(프롬프트 팩으로 2시간 안에 구현·배포 가능한지) | H | timeline_2h.md 리허설 기록 표 | 막힌 점 기록 | T-E3 | hold (사람 리허설 대기) |
| T-E5 | 10/07 Bloom x Lovable 행사 구현·배포 | H | Lovable 공개 URL | D-40 위반 0(가짜 후기·AI 차량 이미지·광고 미표기 없음) | T-E4 | hold (10/07 행사 대기) |

## E. 세션 로그
| 세션 | 날짜 | 상태 | 변경 요약 | 테스트 | 다음 |
|---|---|---|---|---|---|
| 0 | 2026-10-02 | done (승인됨) | Plan Mode. 이 파일만 수정: §A·§B 작성, §C 확정, §G~§M 추가, T0.x 상태 갱신, T1.3 정정, T2.10 추가 | `pnpm test` 건너뜀(package.json 없음) | T0.2·T0.3·T0.6(§K의 S1 항목) 완료 후 Session 1 |
| 1 | 2026-10-02 | done (승인·병합됨) | 브랜치 session/01-scaffold. pnpm 모노레포(apps/web, packages/schemas, packages/consensus), TS strict, Node 24 고정, Next.js 16 + Tailwind 4 빈 셸, enum 21종·ExtractorOutput·WriterOutput·EntityParserOutput Zod, config 4종, consensus 골격, synthetic 리뷰 4편 | `pnpm test` 64/64 통과, `pnpm typecheck` 통과, `pnpm build` 성공, dev GET / 200 | Session 2 (Docker 실행 + §K D-06·D-07·D-08·D-09·D-10 결정 필요) |
| 2 | 2026-10-02 | done (사람 승인 대기) | 브랜치 session/02-schema. 마이그레이션 0001~0012(M1~M11 + 0012 트리거 수정), pgTAP 8파일(헬퍼 1 + 테스트 7), Vitest 문서 대조 테스트 2개, Supabase 타입 생성. 2A·M8·M9·M10·M11을 단계별로 db reset 검증 후 각각 커밋 | `supabase test db` 9파일 128/128 통과(PR #4 리뷰 반영: 080_function_audit, D-26 UPDATE·DELETE 차단, EMPTY_SET passed 검증, 0013 pg_temp 고정·섀도잉 테스트, #13·#3 전용 테스트), `pnpm test` 79/79 통과, `pnpm typecheck` 통과 | Session 3 전에 Lovable 타깃 결정 메모 검토 필요 |
| 3 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s03-sources. seed.ts, 매직링크 로그인·proxy.ts(/admin 가드), server.ts·user.ts·transition.ts(DENIED 기록), POST /api/v1/admin/sources·/{id}/rights·/{id}/ingest, /admin·/admin/sources, robots·문단 분리·1회 fetch. 사람 차례: T3.1 trims_kr.csv, T3.2 sources.csv | `pnpm test` 91 · `pnpm test:db` 13 · `supabase test db` 128 · `pnpm e2e` 3 · `pnpm build` | S4 (T3.1·T3.2는 S10 전까지 사람) |
| 4 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s04-extractor. Entity Parser·Extractor(상한·재시도·청크·비용), POST …/sources/{id}/extract, PATCH /admin/claims/{id}, POST …/transition, /admin/claims. 사람 차례: T4.8(실제 소스 1개, API 키 필요) | `pnpm test` 97 · `pnpm test:db` 21 · `pnpm e2e` 4 · `supabase test db` 128 · `pnpm build` | S5 |
| 5 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s05-mapping. matcher.ts(코드), KR self-mapping, mappings/service(확정 → MAPPED), vehicles/service(트림·가격·확인·FACT 검증), API: reviews/{id}/match, mappings, trims, trims/{id}, trims/{id}/prices, claims/{id}/verify. 화면 /admin/vehicles/{generation}, /admin/mappings | `pnpm test` 100 · `pnpm test:db` 26 · `pnpm e2e` 5 · `supabase test db` 128 · `pnpm build` | S6 |
| 6 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s06-consensus. packages/consensus(계산·재계산), 마이그레이션 0014(replace_consensus_snapshots, service_role 전용), scripts/recompute.ts, POST /api/v1/admin/consensus/recompute, /admin/consensus/{generation} | `pnpm test` 115 · `pnpm test:db` 29 · `pnpm e2e` 6 · `supabase test db` 137 · `pnpm build` | S7 |
| 7 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s07-public. 마이그레이션 0015(v_published_contents, v_trim_deltas, v_*_preview, v_consensus_latest.trim_split), 공개 API 3개, /compare·/cars 허브·global-reviews(ISR), 미리보기(토큰·rewrite·noindex), sitemap·robots | `pnpm test` 120 · `pnpm test:db` 29 · `pnpm e2e` 12 · `supabase test db` 149 · `pnpm build` · Lighthouse 미실행 | S8 |
| 8 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s08-evidence. 마이그레이션 0016(event_rate_hits, event_rate_check), GET /api/v1/claims/{id}/evidence, POST /api/v1/events, 근거 서랍, 이벤트 훅, /privacy, compare 모바일 세로 배치 | `pnpm test` 125 · `pnpm test:db` 29 · `pnpm e2e` 17 · `supabase test db` 156 · `pnpm build` | S9 |
| 9 | 2026-10-03 | done (PR 대기) | 브랜치 v1/s09-writer. 마이그레이션 없음. Writer·인용 검증·lint, content API 5개(contents, transition, approvals, publications, publish-gate), /admin/publish, check-bundle, 전체 흐름 E2E | `pnpm test` 130 · `pnpm test:db` 34 · `pnpm e2e` 19 · `supabase test db` 156 · `pnpm build` · `pnpm check:bundle` 0 hits | S10 |
| 10 | 2026-10-03 | CC 부분 done, 사람 대기 | 브랜치 v1/s10-real-data. README 배포 체크리스트·push 절차, report-human-time.sql(D-78), 이벤트 보관 절차(D-79), DB 타입 재생성. 실데이터·원격 push·배포·게시는 사람 차례 | `pnpm db:reset` · `pnpm db:test` 156 · `pnpm test` 130 · `pnpm test:db` 35 · `pnpm build` · `pnpm check:bundle` 0 hits | 사람: T10.1~T10.4, T10.7, T10.8 |

## F. 변경 이력 (태스크 추가·삭제 사유)
| 날짜 | 세션 | 변경 | 사유 |
|---|---|---|---|
| 2026-10-02 | 0 | §C 순서 변경: users·workflow_runs·state_transitions·app_config·markets를 M2 core로 이동, M3 master / M4 sources_claims(+source FK ALTER) / M5 mappings / M6 contents / M7 정적 시드 / M8 functions / M9 RLS / M10 views / M11 publish_gate로 재배열 | 기준안은 FK가 아직 만들어지지 않은 테이블을 참조함. 티켓 02의 2A/2B/2C 체크포인트와 파일 경계를 맞춤 |
| 2026-10-02 | 0 | T1.3 "Zod enum 12종" → "21종" | 02 §2의 enum은 21개(기준안 §C의 "20개"도 오기) |
| 2026-10-02 | 0 | T2.10 추가 | 02 §5가 "두 곳 값 일치는 테스트로 확인"을 요구하는데 담당 태스크가 없었음 |
| 2026-10-02 | 0 | 정적 시드 정본을 M7 마이그레이션으로 지정, seed.ts는 같은지만 검사 | 티켓 02(transition 테스트에 전이표 필요)와 티켓 03(seed.ts가 state_transitions·app_config 적재)이 겹침 |
| 2026-10-02 | 0 | D-01 NODE_VERSION 20 LTS → 24 LTS로 정정, §J·§K 표기 갱신 | Node 20 EOL(2026-04-30), Vercel이 2026-10-01부터 Node 20 새 배포 차단 |
| 2026-10-02 | 1 | TypeScript는 latest 7.x 대신 6.0.3 사용 | TS 7은 네이티브 컴파일러로 JS API가 바뀌어 Next.js 16 타입체크 호환이 확인되지 않음. 7 전환은 별도 결정 |
| 2026-10-02 | 1 | apps/web next.config에 `agentRules: false` | `next dev`가 apps/web에 AGENTS.md·CLAUDE.md를 자동 생성함. 프로젝트 규칙은 루트 CLAUDE.md 하나로 유지 |
| 2026-10-02 | 1 | consensus 상수(DIMENSIONS 그룹 외 DEFAULT_WEIGHT·MIN_REVIEWS_FOR_DISPLAY·등급 구간)는 Session 6으로 미룸 | D-06(등급 경계) 미결. DIMENSIONS_GLOBAL/KR, REVIEW_MARKETS, 등급 코드(D-05)만 packages/schemas에 둠 |
| 2026-10-02 | 2 전 | §K D-06·D-07·D-08·D-09·D-10·D-17, §L C-02를 결정됨으로 표기 | 사람이 Session 2 전 결정 5건을 확정(00_DECISIONS 1070fb6). D-08 안 2 채택으로 D-17 함께 해결, CLAUDE.md 규칙 1을 content 해시 / claim HUMAN+evidence로 범위 조정(9f19a49) |
| 2026-10-02 | 2 전 | §K D-22·D-23·D-24, §L C-13·C-14 추가(결정됨). 태스크 T2.11·T2.12·T3.10·T3.11 추가 | Session 2 마이그레이션 설계 중 발견한 충돌·미결 5건을 사람이 결정(00_DECISIONS 276c7e0, CLAUDE.md 규칙 1 9abf710). 거부 기록은 서버 래퍼로(C-13), 사람 행위자는 auth.uid()로 확인(D-22)하므로 테스트 헬퍼와 Session 3 래퍼·사용자 클라이언트가 필요 |
| 2026-10-02 | 2 | §K D-25·D-26 추가(결정됨), transition() 검사 순서 확정 | Session 2 게이트 설계 중 대상 0개 처리가 미정(D-25), 02 §7 EDITOR 목록에 claim_verifications 누락(D-26). 사람이 결정(00_DECISIONS) |
| 2026-10-02 | 2 | 마이그레이션 0012_fix_mapping_dimensions_trigger.sql 추가 (§C M1~M11 밖) | 0005의 트리거 함수가 trim_mappings에서 실행될 때 old.mapping_id를 해석해 42703 오류. 0005는 이미 커밋돼 수정하지 않고 새 마이그레이션으로 함수 교체 |
| 2026-10-02 | 2 | 파일명은 §C 표기 그대로 0001_~0012_ (타임스탬프 아님) | 계획서 §C 파일명과 일치 |
| 2026-10-02 | 2 | 게이트 비율 계산을 NULLIF + plpgsql IF로 작성, transition()의 게이트 호출은 중첩 IF | CASE·AND만으로는 계획 단계 상수 접기 시 0 나누기·미존재 함수 해석을 막지 못함. EMPTY_SET(D-25)을 분모 사용 전에 판정 |
| 2026-10-02 | 2 | 513개 조합 테스트의 기대값을 테스트 안의 docs/02 §6 전이표 사본에서 생성, Vitest가 docs/02 원문을 파싱해 사본·CSV·0007과 대조 | 기대값이 구현(transition())이나 시드 테이블에서 오지 않도록 |
| 2026-10-02 | 2 | 공유 DB 테스트 헬퍼 위치 supabase/tests/000_helpers.sql (계획의 tests/helpers 대신) | supabase test db는 supabase/tests만 실행. 헬퍼는 tests 스키마에 커밋되고 이후 파일이 재사용 |
| 2026-10-02 | 2 | 마이그레이션 0013_secdef_search_path_pg_temp.sql 추가 (§C M1~M11 밖) | SECURITY DEFINER 함수 8개의 search_path가 public뿐이면 pg_temp가 암묵적으로 먼저 검색되어, EDITOR가 임시 테이블 approvals로 content 승인을 통과시킬 수 있었음(음성 대조로 확인). 커밋된 마이그레이션은 수정하지 않고 ALTER FUNCTION으로 public, pg_temp 고정 |
| 2026-10-02 | 2 후 | §K D-27 추가(결정됨), 보류 항목 T-L1 추가 | 최종 배포 타깃으로 Lovable이 제기됨. V1 범위·스택은 유지하고, 공개 사이트 이전은 30일 게이트 후 스파이크 결과로 별도 결정 |
| 2026-10-02 | 3 전 | §K D-14·D-16 결정됨, D-28~D-34 추가(결정됨), §L C-15 추가, T3.3 seed.ts 범위 정정, T3.4·§G middleware.ts → proxy.ts | Session 3 사전 점검 결정 승인(00_DECISIONS ba442a2). Next.js 16에서 middleware.ts 파일 규약이 proxy.ts로 바뀜(설치된 Next 문서 확인). 티켓 03의 seed 범위 문구보다 계획서 §C·§F가 정본 |
| 2026-10-03 | 3 | T3.5 lint를 eslint 규칙 대신 Vitest 소스 검사로 구현, POST /api/v1/admin/sources/{id}/rights 추가 | 저장소에 eslint가 없고(Next 16은 next lint 없음) 같은 검사를 `pnpm test`에서 강제할 수 있음. D-31 "사람이 rights 확인 후 전이"를 할 API가 03 §2 표에 없어 같은 세션 범위로 추가 |
| 2026-10-03 | 4 | 리뷰 트림 후보를 reviews.test_conditions.reviewed_trim_candidate에 저장 | 02 §3.2 reviews에 후보 텍스트 컬럼이 없음. 스키마 변경 없이 S5 Matcher가 읽는다 |
| 2026-10-03 | 5 | 해외 리뷰의 리뷰 시장 트림 행은 매핑 확정 때 사람이 리뷰 표기대로 만든다(에이전트는 trims를 쓰지 않음). 편집자가 읽지 못하는 마스터 테이블(generations 등)은 서버에서 service 클라이언트로 읽기 전용 조회 | 규칙 7(트림을 지어내지 않음)과 02 §7 RLS(편집자 목록에 generations 없음)를 지키기 위함. RLS 변경 없이 화면 표시만 해결 |
| 2026-10-03 | 6 | 마이그레이션 0014 추가(replace_consensus_snapshots), 080 함수 감사 목록에 등록. ReviewDimensionVote 입력에 source_id·kr_trim_id 추가 | 최신 스냅샷 교체가 REST 호출 두 번이면 중간 실패 시 최신 행이 없어짐 → 한 트랜잭션 함수로. source_ids(02 §3.2)와 trim_split(D-21)에 필요한 값이 votes 뷰에 없어 재계산 때 reviews·trim_mappings에서 붙임(뷰는 그대로). PARTIAL 개수는 스냅샷에 칸이 없어 KR 배지는 D-20 규칙(표 수 비교)으로 표시 |
| 2026-10-03 | 7 | 마이그레이션 0015 추가. 미리보기는 proxy rewrite로 별도 동적 라우트(/preview/*)에서 처리. POST /api/v1/admin/contents/{id}/preview-token 추가 | 공개 페이지를 ISR로 두면서 ?preview=를 읽으려면 같은 라우트에서 searchParams를 쓸 수 없음. KR delta·published 목록·trim_split은 기존 v_*에 없어 공개 뷰를 추가(C-06 미리보기 쌍 포함). 토큰 발급 API가 03 §2 표에 없어 같은 세션 범위로 추가 |
| 2026-10-03 | 8 | 마이그레이션 0016. IP 해시 키는 새 환경변수 대신 PREVIEW_TOKEN_SECRET에서 용도 접두어로 파생. 세션 쿠키를 proxy에서도 발급 | D-18 "솔트는 서버 환경변수 + 날짜"를 새 env 키 없이 충족(00 §10 목록 유지). 첫 이벤트가 동시에 나가 세션이 둘로 갈리는 문제 해결. EVENT_RETENTION_MONTHS(13) 삭제 작업은 아직 없음 → S10 운영 체크리스트 |
| 2026-10-02 | 3 전 | §K D-35·D-36·D-37 추가(결정됨), T3.1에 참조 추가 | trims_kr.csv 입력 전에 가격 기준·시드 범위·속성 표기 규칙을 사람이 결정. trim_price_history에 source_id·verified_at 컬럼이 있어 D-37 적용 가능(스키마 변경 없음) |
| 2026-10-02 | E-track | 보류 섹션에 E-track T-E1~T-E5 추가, 00에 D-38~D-41 | 10/07 Bloom x Lovable 행사 대비 Phase 2+ 실험(구경형). V1 범위·데이터층 불변. 번호는 PR #5(D-28~D-37)와 충돌하지 않게 D-38부터 |
| 2026-10-02 | E-track r2 | T-E3 결과 갱신(참조 화면 전 섹션 구현, reviews.json 렌더링 규칙, 목업 비교 5라운드) | Lovable 리허설 기준 화면을 명세 전 섹션으로 완성. 목업 v2 모바일 PNG가 없어 v2 HTML을 390px로 렌더링해 대신 비교 |
| 2026-10-02 | E-track r3 | 00에 D-44~D-47 추가, T-E3 결과 갱신 | 공통 표시 기준(MIN_REVIEWS_FOR_DISPLAY 재사용)·이미지 형식·차종 단위 관심·연료 규칙을 사람이 결정. 합친 카드 2개를 차종별로 분리해 10개 |
| 2026-10-02 | E-track r4 | 00 D-44·D-47 문구 보정, D-48·D-49 추가, T-E3 결과 갱신 | 동률 처리를 화면 기준으로 명확히(N·M 모두 제외), 이미지는 재배포 허용 파일만 포함(첫 로드 외부 요청 0건 유지), dimension 한글 표기 확정 |
| 2026-10-02 | E-track r5 | 00에 D-50 추가, T-E3 결과 갱신 | 사용자 후기 초안(45행, 출처 10건)을 원문 대조 전 상태로 보관하고, 검사·변환 스크립트로만 reviews.json을 만들도록 함. 초안 실데이터로 화면을 점검해 표시 문제 3건 수정 |
| 2026-10-02 | E-track r6 | 00에 D-51 추가, 초안의 겟차 작성자 닉네임을 "겟차 회원"으로 교체, set-checked --sources-file과 data/verified_sources.json 추가 | source_type을 5개 값으로 고정해 검사 오류로 승격, 커뮤니티 회원 닉네임 노출 방지, 대조한 출처 목록을 파일로 관리 |
| 2026-10-02 | E-track r7 | 00에 D-52 추가, audit-url.mjs·build-lovable-bundle.mjs와 data/audit_allowed_hosts.json·audit_rules.json 추가, T-E3 결과 갱신 | Lovable 결과물은 참조 화면과 DOM이 달라 기존 단언을 쓸 수 없으므로, DOM에 의존하지 않는 검사로 공개 조건(FAIL 0)을 정함 |
| 2026-10-02 | E-track r8 | 00에 D-53 추가, build-backup.mjs·optional_backend.sql·check-optional-backend.mjs·event_day_kit.md 추가, first_prompt source_type 주석을 D-51 값으로 수정, T-E3 결과 갱신 | Lovable 배포 실패·크레딧 소진에 대비한 대체 경로와, 리허설 2차의 선택적 신호 수집을 비밀 없이 준비 |
| 2026-10-02 | E-track r9 | first_prompt·optional_backend.md에 "보고 싶어요"·서버 집계 범위(coming_soon 8개, consensus_ready 2개는 버튼 없음) 한 줄 추가, 집계 slug와 cars.json coming_soon 일치 테스트 추가, T-E3 결과 갱신 | 서버 집계 대상과 화면 버튼 범위를 문서와 테스트로 고정 |
| 2026-10-02 | E-track r10 | 00에 D-54~D-58 추가, 사진·근거 경로 패널·출처 국가·영상 click-to-load·가격 사다리·카드뉴스 생성기·시연 섹션, audit-url 검사 추가(사진 표기·미확인 사진·영상 선요청·카드뉴스 배지·후기 대조 전), T-E3 결과 갱신 | 영업 시연 품질을 올리되 출처 추적과 공개 전 차단 규칙을 데이터와 검사로 유지 |
| 2026-10-02 | E-track r11 | 00에 D-61~D-65 추가, 구경 띠(가로 스크롤 카드·사진 모자이크·저장 북마크)·상세 패널·다음에 구경할 차(data/discovery_edges.json)·나의 차고·가격대로 구경·이벤트 이름 상수, "보고 싶어요" 숫자 제거, audit-url에 스크롤 후 요청·준비중 카드 숫자·저장소 차단·사진 위 글자 대비 검사 추가, T-E3 결과 갱신 | 구경형 탐색을 더하되 사진·가격·후기 출처 규칙과 전송 금지를 그대로 유지 |
| 2026-10-02 | E-track r12 | 00에 D-66 추가, data/official_price_sources.json 추가, trims_preview에 X5·7시리즈·X7·타이칸·XC90·RX 500h·디펜더·레인지로버 스포츠 공식 트림 56행, cars.json 연료·시작 트림 갱신, 상세 패널 한국 가격·사다리 차종 칩, audit 가격 검사를 준비중 차종은 표시될 때만 대조로 조정, T-E3 결과 갱신 | 사용자가 E-track 차종·가격 규칙을 넓힘(공식 출처 수동 조회, 추정 없음) |
| 2026-10-02 | E-track r13 | 00에 D-67 추가, 8개 차종 Commons 사진 24장(human_checked:false), 상세 패널 갤러리, 구경 띠를 필터 위로, 한국 가격 접기, proposals/source_collection_review.md(다채널 후기 축적·크롤링 검토), T-E3 결과 갱신 | "원하는 차를 고화질 사진·인포그래픽으로 보고 싶다"는 니즈를 우선으로, 가격은 보조로 |
| 2026-10-02 | E-track r14 | 00에 D-70~D-74 추가, 상세 패널 "전문가는 이렇게 봤어요"(comments-data), 근거 패널 연결, 카드뉴스 6번째 장(확인 행 2개 이상), validate-reviews 따옴표·80자·timestamp·채널명 검사, verified_sources 객체 항목(summary_tool·summary_note_url), data/disclosure.json, audit 전문가 카드·관계 공개 검사, T-E3 결과 갱신 | 유튜브 리뷰어 관점을 출처 링크와 함께 보여 주되 인용·평가·미확인 노출을 막고, AI 요약 도구 사용과 앰배서더 관계를 밝힘 |
| 2026-10-02 | E-track r15 | 00에 D-75~D-77 추가, scripts/lib/mode.mjs·make-photo-sheet·set-photo-checked·build-lovable-assets 추가, 화면·audit-url·번들(MODE 줄, IMAGES 블록)·백업·카드뉴스에 리허설 모드, 초안 1행 문구 수정(WhichCar 520i 실내), rehearsal_1_checklist.md | 확인된 후기 없이도 링크로 확인할 수 있는 단계(리허설)를 만들기 위함. 확인 전 후기·사진·샘플 수치는 어떤 모드에서도 공개하지 않는다. 카드뉴스는 초안을 더 이상 쓰지 않는다. Lovable 사진 한도는 공식 문서(채팅 첨부) 기준, 30장 모두 승인 시 메시지당 10장 초과라 선택지만 보고(결정 대기) |
| 2026-10-03 | S9 | T9.1~T9.8 완료, L에 C-16 추가 | 승인 뒤 되돌아갈 전이가 없어, 게시 직전 전체 게이트를 SCHEDULED 전에 검사하도록 구현(콘텐츠는 APPROVED에 남음) |
| 2026-10-03 | Phase 2 계획 | 00에 D-80~D-86, §L에 C-17~C-20, §O(S11~S15) 추가 | 사용자가 카탈로그 약 55개 라인·2단계 티어·구경 화면 시각화·사진 출처를 선택. CLAUDE.md·01~05는 승인 후 반영 |
| 2026-10-03 | S10 | 00에 D-78(사람 시간 계산법)·D-79(이벤트 보관 수동 실행) 추가, README 배포 절 추가 | 티켓 10의 SQL과 절차에 필요한 값이 00에 없어 권장안으로 추가(사용자 일괄 채택 방침) |
| 2026-10-03 | S10 | 마이그레이션 0017(review_dimension_votes·published_generations를 anon·authenticated에서 revoke), supabase/tests/120 | 외부 리서치 보고서 DC-07(뷰는 RLS를 우회)로 push 전 점검 → 실제 노출 확인(로그인 비편집자 57행). 원격 push 전에 포함 |
| 2026-10-03 | S10 | 원격 Supabase(sijqwazaxkfnbsshmtey)에 0001~0017 push (master 9b3c70d 기준, migration list 로컬=원격, dry-run upToDate) | 사용자 승인 후 실행. 시드·데이터 쓰기 없음 |

## G. 파일·폴더 트리 (목표, V1 범위만)

```
carlens/
├─ package.json · pnpm-workspace.yaml · tsconfig.base.json · .nvmrc(24) · vitest.config.ts · playwright.config.ts
├─ apps/web/                          # Next.js App Router (공개 + /admin + /api/v1)
│  ├─ proxy.ts                         # /admin 인증·403, preview_token, noindex (Next 16: middleware.ts → proxy.ts)
│  ├─ eslint.config.mjs                # server.ts 외 service role·source-raw import 금지
│  └─ src/
│     ├─ app/
│     │  ├─ cars/[brand]/[model]/page.tsx · global-reviews/page.tsx
│     │  ├─ compare/[pair]/page.tsx    # {a}-vs-{b}, 역순 301
│     │  ├─ privacy/page.tsx · sitemap.ts · robots.ts
│     │  ├─ admin/{layout.tsx, sources, claims, vehicles/[generation], mappings, consensus/[generation], publish}
│     │  └─ api/v1/{vehicles, generations, compare, claims, events, admin/...}/route.ts
│     ├─ components/                   # DimensionBar, DisagreementBadge, KrBadge, WeightPanel, EvidenceDrawer
│     ├─ lib/
│     │  ├─ db/server.ts               # SUPABASE_SERVICE_ROLE_KEY를 읽는 유일한 파일
│     │  ├─ db/browser.ts              # anon 키만
│     │  ├─ agents/{client, entity_parser, extractor, matcher, writer}.ts
│     │  ├─ ingest/{fetch-article, robots, clean, manual}.ts
│     │  ├─ citations/validate.ts · lint.ts
│     │  └─ preview/token.ts
│     └─ types/supabase.ts             # pnpm db:types 생성물
├─ packages/
│  ├─ schemas/src/{enums, agents, api}.ts (+ *.test.ts)
│  └─ consensus/src/{index, gini, grade}.ts · fixtures/*.json (+ *.test.ts)
├─ config/{agents, publish-gates, lint-phrases, analytics}.ts
├─ scripts/{seed, recompute, validate-citations, check-bundle}.ts · report-human-time.sql
├─ supabase/
│  ├─ config.toml · migrations/0001~0011_*.sql · tests/*.sql(pgTAP) · seed/*.csv
└─ tests/
   ├─ fixtures/synthetic/*.md          # 가상 리뷰 4편(en 2, ko 2), synthetic 표기
   ├─ fixtures/agent-responses/*.json  # LLM mock 응답
   └─ e2e/publish-flow.spec.ts
```

- CLAUDE.md의 `src/lib/db/server.ts`는 `apps/web/src/lib/db/server.ts`로 해석한다. 루트 `scripts/*.ts`도 service role이 필요하면 이 모듈을 import하고, 다른 곳에서 키를 읽지 않는다(G1 유지).
- out-of-scope 시스템(n8n, YouTube API, 결제, 뉴스레터 등)은 폴더도 만들지 않는다.

## H. 세션 의존 그래프

```
S0 계획 ──(사람 승인 + §K S1 결정)──▶ S1 스캐폴드·enum·Zod·config·픽스처
S1 ──▶ S2 스키마(2A→2B→2C)  [Docker 필요, §K S2 결정 필요]
S2 ──▶ S3 시드·Auth·Source Inbox·Ingestion  [trims_kr.csv(H, T3.1) 필요, §K S3 결정 필요]
S3 ──▶ S4 Agent client·Entity Parser·Extractor·Claim Review  [ANTHROPIC_API_KEY는 수동 확인 때만, 테스트는 mock]
S4 ──▶ S5 Fact Check·Matcher·Mapping
S2 ──▶ S6 Consensus 순수 로직(T6.1·T6.2만 S2 이후 가능) ; T6.3·T6.4는 S5 이후
S6 ──▶ S7 공개 API·페이지 ──▶ S8 Drawer·Analytics ──▶ S9 Writer·승인·게시·E2E ──▶ S10 실제 데이터·배포
H 병행: T3.1 trims_kr(S3 전) · T3.2 sources 16개(S10 전) · Vercel/Supabase Cloud(S10 전)
```
진행 순서는 CLAUDE.md "Build order"를 그대로 따른다. 병렬로 진행하지 않는다.

## I. 테스트 매트릭스

| # | 릴리스 차단 테스트(티켓 00 §12) | 계층 | 위치 | 세션 |
|---|---|---|---|---|
| 1 | anon은 private 테이블 SELECT 불가 | RLS | supabase/tests/rls_anon.sql | S2 |
| 2 | SERVICE_AGENT는 APPROVED 불가 | transition | supabase/tests/transition_approved.sql | S2 |
| 3 | evidence 없는 claim은 공개 불가 | DB(gate·전이) | supabase/tests/publish_gate.sql | S2 (claim 전이 쪽은 C-02 해결 후) |
| 4 | 승인 후 수정하면 해시 불일치로 실패 | transition | supabase/tests/content_hash.sql + API 테스트 | S2, S9 |
| 5 | 같은 votes → 같은 snapshot | consensus | packages/consensus/*.test.ts | S6 |
| 6 | review·dimension당 claim이 여러 개여도 vote 1개 | DB view | supabase/tests/votes_view.sql | S2 |
| 7 | NOT_APPLICABLE은 KR_APPLICABLE에서 제외 | view + consensus | votes_view.sql, consensus test | S2, S6 |
| 8 | 미인용 Writer 문장 거부 | citation | packages/schemas/src/citations.test.ts, tests/db/publish.db.test.ts | S9 |
| 9 | client bundle에 service role 키 없음 | build | scripts/check-bundle.ts | S9 (lint는 S3) |
| 10 | 비공개 콘텐츠는 preview_token 없이 접근 불가 | route/E2E | apps/web tests + Playwright | S7 |
| 11 | 역순 compare slug 301 | route | compare route test | S7 |
| 12 | Compare에 승자·총점 없음 | UI/E2E | Playwright + DOM 검사 | S7 |
| 13 | evidence를 잃은 claim → gate false, PUBLISHED 실패 | DB | publish_gate.sql | S2 |
| 14 | MAX_AGENT_CALLS_PER_SOURCE에서 중단, NEEDS_HUMAN | agent | src/lib/agents/client.test.ts | S4 |

| 계층 | 도구 | 범위 | 실행 명령 |
|---|---|---|---|
| 단위 | Vitest | enum 1:1, Zod, config 값, consensus(≥10, gini 0·1 경계), citation·lint, chunking, matcher threshold | `pnpm test` |
| DB / RLS / 전이 | pgTAP(supabase test db) | 제약, 전이표 순회(허용 34 + 비허용 조합), APPROVED/PUBLISHED 규칙, RLS 역할별, 뷰 결과, 게이트 항목별 | `pnpm db:test` |
| API | Vitest + 로컬 Supabase | 409, 422, 403, 429, Idempotency, excerpt 비노출 | `pnpm test` |
| 설정 일치 | Vitest | app_config ↔ publish-gates.ts ↔ CSV (T2.10) | `pnpm test` |
| 보안 | 스크립트 | 빌드 산출물 키 grep(G1), lint 금지 import | `pnpm build && tsx scripts/check-bundle.ts` |
| E2E | Playwright 1 시나리오 | 픽스처→PUBLISHED→공개 200+이벤트, 301, preview 404/noindex, 승자 없음, 이미지 없음 | `pnpm e2e` |

## J. 사람이 사전 준비할 것

| 항목 | 필요 시점 | 비고 |
|---|---|---|
| Docker Desktop 실행 | Session 2 시작 전 | 지금 데몬이 꺼져 있음 |
| Node 24 LTS 사용 (D-01 정정: 24 LTS) | Session 1 시작 전 | 현재 v24.18.0으로 충족 (§K D-01) |
| GitHub 원격 저장소 생성·연결 | Session 1 시작 전 | 세션당 PR 1개 규칙 |
| §K의 S1 결정 처리 후 00_DECISIONS.md에 반영 | Session 1 시작 전 | |
| Supabase Cloud 프로젝트, Anthropic API 키, LLM_MODEL_EXTRACT/WRITE 모델 ID, PREVIEW_TOKEN_SECRET | 로컬 개발은 Session 4 수동 확인 전, Cloud는 Session 10 전 | 로컬 Supabase는 `supabase start`가 키를 발급함 |
| trims_kr.csv 실제 KR 트림·가격·공식 URL (T3.1) | Session 3 전 | CC는 값을 만들지 않음 |
| 첫 ADMIN 사용자 지정(이메일) | Session 3 | users.app_role 부여 방식은 §K D-16 |
| sources.csv 16개 URL과 rights_status 판정 (T3.2) | Session 10 전 | |
| Vercel 프로젝트, Search Console·서치어드바이저 | Session 10 | |

## K. DECISION_NEEDED

필요 시점: S1 = Session 1 시작 전에 필요함. 나머지는 해당 세션 전까지만 정하면 된다.

| ID | key | 필요 시점 | 내용 / 결정할 것 |
|---|---|---|---|
| D-01 | NODE_VERSION | S1 | 결정됨: 24 LTS(정정). `.nvmrc`·`engines`는 Session 1에서 24로 고정 (00_DECISIONS "Session 0 결정" 절) |
| D-02 | LINT_PHRASES | S1 | `config/lint-phrases.ts` 목록이 00에 없다. 05 §5의 예시 5개("등"으로 열린 목록)와 일반화 표현("해외에서는 모두", "리뷰어들은 전부")을 확정 목록으로 쓸지 |
| D-03 | LLM_TEMPERATURE_WRITE | S1 | writer.md frontmatter에는 0.2가 있지만 00에는 EXTRACT 온도만 있다 |
| D-04 | ENTITY_PARSER_OUTPUT_SCHEMA | S1 | §L C-07 참조 |
| D-05 | DISAGREEMENT_GRADE_CODES | S1 | 03 예시에는 `SOME_DISAGREEMENT`, `DISAGREEMENT`만 있고 "의견 일치" 코드가 없다(예: `AGREEMENT`?) |
| D-06 | DISAGREEMENT_GRADE_BOUNDARY_RULE | S2 | **결정됨** (2026-10-02, 00_DECISIONS 'Session 0 결정' 확정 값 표). 구간 0.00–0.33 / 0.34–0.66 / 0.67–1.00 사이에 빈틈이 있다. 흔한 값인 2:1 분포의 지수 0.6667이 0.66과 0.67 사이에 들어간다. "소수 둘째 자리 반올림 후 판정"인지, "< 0.34 / < 0.67" 기준인지 |
| D-07 | NON_ENUM_STATUS_VALUES | S2 | **결정됨** (2026-10-02, 00_DECISIONS 'Session 0 결정' 확정 값 표). text 상태 컬럼의 허용 값 집합(§L C-08): generations.status, trim_mappings.status(PROPOSED/CONFIRMED/…?), publications.status, workflow_runs.status |
| D-08 | CLAIM_APPROVAL_RULE | S2 | **결정됨** (2026-10-02, 00_DECISIONS 'Session 0 결정' 확정 값 표). §L C-02 참조. claim APPROVED에 approvals 행과 해시가 필요한지, 해시 정의, EDITOR 승인 가능 여부, evidence ≥1 검사 위치 |
| D-09 | INDEPENDENT_SOURCE_DEFINITION | S2 | **결정됨** (2026-10-02, 00_DECISIONS 'Session 0 결정' 확정 값 표). MIN_INDEPENDENT_SOURCES 8개를 "서로 다른 source 행"으로 셀지 "서로 다른 publisher"로 셀지, OFFICIAL source를 포함할지, 집계 범위가 generation 전체인지 content가 사용한 claim인지 |
| D-10 | FACT_VERIFIED_RATIO_SCOPE | S2 | **결정됨** (2026-10-02, 00_DECISIONS 'Session 0 결정' 확정 값 표). 분모가 generation의 APPROVED FACT 전체인지 content가 쓴 FACT인지. 05 §5에 따라 Writer는 미검증 FACT를 받지 않으므로, content 기준이면 항상 100%가 된다. 같은 claim에 검증이 여러 번 있으면 최신 결과만 볼지<br>00 §5 MIN_FACT_VERIFIED_RATIO의 '30일부터 0.80' 단서 — 기산점(무엇의 30일인지)과 적용 방식이 문서에 없어 config에 넣지 않음. D-10과 함께 Session 2 전에 결정. |
| D-11 | MODEL_PRICING_USD | S4 | workflow_runs.cost_usd와 COST_ALERT 계산에 쓸 모델별 input/output 토큰 단가. 모델 ID가 env 값이라 단가 출처가 없다 |
| D-12 | MATCHER_PROMPT | S4 | 03은 Matcher를 "코드+LLM, 호출 2회"로 정의하지만 prompts/matcher.md가 없다. 프롬프트를 사람이 작성할지, V1은 코드 매칭만 할지 |
| D-13 | RETRY_COUNTS_TOWARD_CALL_CAP | S4 | 재시도(≤2)가 MAX_AGENT_CALLS_PER_SOURCE(6)에 포함되는지. 포함하면 청크 2개 이상에서 재시도가 몇 번만 나도 상한에 걸린다. 또 90,000자를 넘는 본문은 청크가 4개 이상이라 "extract ≤3"을 넘는데, 이 경우 NEEDS_HUMAN으로 보낼지 |
| D-14 | OFFICIAL_SOURCE_RECORD | S3 | **결정됨** (2026-10-02, 00_DECISIONS). OFFICIAL + MANUAL_NOTE + LINK_ONLY, 독립 소스 수 제외. trims_kr.csv의 official_source_url로 sources 행을 만들 때 ingestion_method(NN, 3개 중 하나)와 rights_status를 무엇으로 할지 |
| D-15 | KR_SELF_MAPPING_STATUS | S5 | KR 리뷰의 SAME self-mapping을 자동 생성할 때 CONFIRMED로 둘지 PROPOSED로 두고 사람이 확정할지. review MAPPED는 HUMAN만 가능하다 |
| D-16 | ADMIN_PROVISIONING | S3 | **결정됨** (2026-10-02, 00_DECISIONS). 매직링크 가입 후 SQL로 users·app_role 부여, 이메일은 환경변수를 읽는 로컬 스크립트로만. 첫 ADMIN과 이후 EDITOR의 users 행·app_role 부여 방식(SQL 수동 / 관리 화면 / 초대). V1 관리자 화면 목록에 사용자 관리가 없다 |
| D-17 | CLAIM_EDIT_AFTER_APPROVAL | S4 | **결정됨** (2026-10-02, D-08로 해결: APPROVED claim 내용 UPDATE는 트리거로 차단, 변경은 REJECTED 후 새 claim). PATCH /admin/claims로 APPROVED claim을 고칠 수 있는지. APPROVED→EXTRACTED 전이가 없어서, 고칠 수 있으면 재검수 없이 공개 문구가 바뀐다 |
| D-18 | RATE_LIMIT_STORE | S8 | Vercel 서버리스에서는 인스턴스 메모리 카운터가 공유되지 않는다. IP 기준 60/min을 지키려면 IP(또는 해시)를 저장해야 하는데 PII 정책과 충돌한다. 저장소(Postgres 테이블 + 해시 IP + 보존기간, 또는 인스턴스 단위 근사 허용) |
| D-19 | PREVIEW_TOKEN_SPEC | S7 | contents.preview_token(저장형)과 PREVIEW_TOKEN_SECRET(서명형)이 둘 다 있다. 방식(HMAC(content_id, version) 등), 만료, 재발급 조건 |
| D-20 | KR_BADGE_RULE | S7 | Compare의 KR 적용 배지(전체/일부/해외 전용)를 applicability 분포에서 어떻게 정할지 |
| D-21 | TRIM_EXPLAINED_DISAGREEMENT_RULE | S6 | global-reviews의 "트림 차이로 설명되는 이견" 판정 규칙과 consensus_snapshots.trim_split jsonb 형식 |
| D-22 | HUMAN_ACTOR_AUTH_BINDING | S2 | **결정됨** (2026-10-02, 00_DECISIONS). actor=HUMAN이면 auth.uid() = actor_user_id + users.app_role ∈ (ADMIN, EDITOR). SERVICE_AGENT·SYSTEM은 service_role 호출만. 사람 전이는 로그인 사용자 JWT 클라이언트로 호출 |
| D-23 | CLAIM_IMMUTABLE_ERROR_CODE | S2 | **결정됨** (2026-10-02, 00_DECISIONS). 승인된 claim 내용 UPDATE 시 `CLAIM_IMMUTABLE` |
| D-24 | CONTENT_BODY_SHAPE | S2 | **결정됨** (2026-10-02, 00_DECISIONS). contents.body = WriterOutput. kr_delta 검사는 body->'sections'의 section_key만 사용 |
| D-25 | GATE_EMPTY_SET_RULE | S2 | **결정됨** (2026-10-02, 00_DECISIONS). 게이트의 비율·"모두 만족" 조건에서 대상이 0개이면 실패, 리포트 사유 EMPTY_SET |
| D-26 | CLAIM_VERIFICATIONS_RLS | S2 | **결정됨** (2026-10-02, 00_DECISIONS). EDITOR·ADMIN은 SELECT·INSERT만, verified_by = auth.uid() WITH CHECK, 사용자 JWT 클라이언트로 기록 |
| D-27 | LOVABLE_ROLE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). V1은 Next.js 단일 앱(관리자 포함, CC 구현), Lovable은 시안 도구. 30일 게이트 후 스파이크(T-L1). Lovable은 스키마·RLS·마이그레이션 변경 금지, 운영 Supabase 공유 금지, service-role 키 사용 금지. Session 3~10 범위 변경 없음 |
| D-28 | URL_HASH_RULE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). 정규화(호스트 소문자, fragment·끝 슬래시 제거, 쿼리 정렬, utm_*·fbclid·gclid만 제거) 후 sha256. 제거 목록은 config |
| D-29 | FETCH_POLICY | S3 | **결정됨** (2026-10-02, 00_DECISIONS). UA carlens-bot/0.1 + 선택적 연락처(env, 개인 이메일 금지), 타임아웃 10초, 최대 2MiB. 값은 config |
| D-30 | TEXT_SEGMENTATION | S3 | **결정됨** (2026-10-02, 00_DECISIONS). HTML 블록 요소 단위 문단, 1부터 번호, parser_version 함께 저장 |
| D-31 | SOURCE_INTAKE_FLOW | S3 | **결정됨** (2026-10-02, 00_DECISIONS). 등록은 NEW, 사람이 rights 확인 후 전이, 자동 전이 없음 |
| D-32 | INGEST_EXECUTION_ROLE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). 사용자 JWT로 EDITOR 확인 후 수집은 service role(SYSTEM), 요청자는 workflow_runs에 기록하되 HUMAN 아님 |
| D-33 | SEED_EMPTY_PRICE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). trim은 넣고 가격 행만 건너뛰며 경고 |
| D-34 | RAW_RETENTION_ENFORCEMENT | S3 | **결정됨** (2026-10-02, 00_DECISIONS). V1은 만료 목록 출력 수동 스크립트 |
| D-35 | PRICE_BASIS | S3 | **결정됨** (2026-10-02, 00_DECISIONS). 공식 권장소비자가격, 원 단위 정수, KRW. 옵션·등록비용·프로모션 제외. valid_from = 가격표 기준월 1일. VAT는 가격표에 명시된 경우에만 포함으로 기록, 미명시(벤츠 2026.09.10)는 확인 전 가격 빈칸(D-33) |
| D-36 | V1_SEED_SCOPE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). G60 세단 내연·PHEV 13개 트림(520i~550e) + W214 세단 트림. i5·M5·투어링은 V1 시드 제외(30일 확장 후보) |
| D-37 | TRIM_ATTRIBUTE_RULE | S3 | **결정됨** (2026-10-02, 00_DECISIONS). trim_name 공식 표기 그대로, powertrain_json은 fuel만, drivetrain은 xDrive 또는 4MATIC이면 AWD 그 외 RWD(공식 사양 확인 전 임시, verified_at 전 확인), 패키지는 trim_name에만, 가격 행 source_id·verified_at은 trim과 동일 |

### Phase 2 DECISION_NEEDED (2026-10-04)

| key | 권장안 | 메모 |
|---|---|---|
| VAT_STATEMENT_FOR_BROWSE_PRICES (D-90 제안) | **권장**: 한국 공식 사이트·가격표의 "권장소비자가격/소비자 판매가격/차량 가격"은 소비자 대상 표시 가격이므로 구경 화면(TIER_B)에는 "공식 표시 가격(VAT 표기 없음)" 라벨로 공개하고, 리뷰 합의·비교 계산에는 쓰지 않는다. 근거: 국내 가격표시 관행상 소비자 판매가격은 부가세 포함 표시가 원칙(법률 확인 필요). 대안: D-35 유지(벤츠·아우디·포르쉐·테슬라·렉서스·볼보·지프 가격 비공개) | S12 데이터의 price_observed* 열을 price로 옮기는 스크립트만 돌리면 된다. 사람 결정 전에는 바꾸지 않는다 |

### 트랙 G DECISION_NEEDED (2026-10-06, §W, 출처 문서 §5)

| key | 결정할 것 | 메모 |
|---|---|---|
| NOTIFY_EMAIL_COLLECTION | 알림·뉴스레터(이메일 수집) 허용 여부 | 현재 규칙은 "연락처를 수집하지 않는다"이고 채널 설명문에도 그렇게 적었다. 설계도의 알림 구독을 켜려면 이 원칙의 예외 결정이 필요하다. 결정 전에는 G3-1(브라우저 내 표시)로 대체 |
| TIER_B_COMPARE_SCOPE | TIER_B 차종 비교의 범위 | 리뷰 없는 차종끼리 공식 가격·제원·사진만 비교하는 것을 허용할지 |
| PROMOTION_HISTORY | 프로모션 이력 표시 여부 | 공식 공지 출처가 있어도 표현·시점 오해 위험이 있어 별도 결정 필요 |
| DOMESTIC_OWNER_REVIEWS | 국내 차주 후기(두 번째 소스 계층) | 설계도상 30일 Pivot 옵션이며 커뮤니티 약관·권리 확인이 선행된다. 이번 트랙에는 넣지 않는다 |

## L. DOC_CONFLICT

| ID | 파일·절 | 충돌 | 권고 해결 |
|---|---|---|---|
| C-01 | 02 §5 transition() 단계 2·3 ↔ 티켓 02 (b), 03 §1 오류 코드 | 02는 전이표 검사를 먼저 하므로 SERVICE_AGENT→APPROVED는 `TRANSITION_NOT_ALLOWED`가 된다. 티켓 02 (b)는 `HUMAN_APPROVAL_REQUIRED`를 기대한다 | transition()이 "to_state=APPROVED이고 actor≠HUMAN"을 먼저 검사해 `HUMAN_APPROVAL_REQUIRED`를 던지게 02 §5 순서를 바꾼다 |
| C-02 | CLAUDE.md 규칙 1, 02 §5 단계 3 ↔ 02 §6 Claim, 02 §7 RLS, 03 §2, 01 §7 | 규칙 1과 transition()은 APPROVED 전부에 approvals 행과 entity_hash 일치를 요구한다. 그런데 해시는 content_hash만 정의돼 있고, approvals.stage='REVIEW_REQUIRED'는 content 상태다. approvals INSERT는 ADMIN만 가능하지만 claim 승인 API는 EDITOR+다. 또 01 §7의 "evidence 없는 claim은 APPROVED 불가"를 강제하는 위치가 없다 | (안 1) claim 승인에도 approvals를 쓴다: claim_hash() 정의, stage='CLAIM_REVIEW', EDITOR도 claim 대상 INSERT 허용, transition()에 evidence ≥1 검사 추가. (안 2) claim은 HUMAN actor + evidence ≥1만 요구하고, approvals 해시는 content에만 적용하도록 CLAUDE.md 규칙 1을 고친다. 사람이 결정 → D-08<br>**결정됨** (2026-10-02): 안 2 채택(D-08). CLAUDE.md 규칙 1 수정(9f19a49). |
| C-03 | 02 §5 check_publish_gate "content_hash가 승인 해시와 일치" ↔ 04 §2 Publish Queue "승인 버튼은 게이트 통과일 때만 활성" | 승인 전에는 승인 해시가 없어서 게이트가 늘 false다. 그러면 승인 버튼이 절대 켜지지 않는다 | publish_gate_report에서 승인 해시 항목을 따로 분리한다. 버튼은 "승인 항목을 뺀 나머지 전부 통과"로 켜고, PUBLISHED 전이는 전체 게이트로 판단한다 |
| C-04 | 티켓 03 "robots 불허 URL은 LINK_ONLY로 표시" ↔ 05 §1 "UNKNOWN은 사람이 확정" | 시스템이 rights_status를 자동으로 LINK_ONLY로 바꾸면 사람 권리 확인을 건너뛴다 | fetch_error='ROBOTS_DISALLOWED'만 기록하고 UI에 "LINK_ONLY 권장"으로 표시한다. rights_status 변경은 사람만 한다 |
| C-05 | 05 §2 "trim_dependent=true claim만 NOT_APPLICABLE이면 KR 집계 제외" ↔ 00 CONSENSUS_SCOPES, 02 §4, 01 §7 (applicability 기준 vote 제외) | 제외 단위가 claim(trim_dependent만)인지 vote(축 전체)인지 다르다 | vote 단위 규칙(00)을 따른다. NOT_APPLICABLE이거나 매핑이 없으면(NULL) KR_APPLICABLE에서 제외한다. 05 §2를 그에 맞춰 고친다 |
| C-06 | 02 §4 "뷰는 PUBLISHED contents에 연결된 generation만 노출" ↔ 04 §1, 00 PREVIEW (preview_token으로 비공개 콘텐츠 렌더) | 비공개 콘텐츠의 미리보기에 필요한 데이터를 v_*가 돌려주지 않는다. 첫 게시 전 E2E 미리보기가 빈 화면이 된다 | 공개 뷰는 그대로 둔다. 미리보기는 서버에서 preview_token 검증 후 같은 정의의 `v_*_preview`(service_role 전용, anon 권한 없음)를 읽는다. 02 §4에 추가하고 G6 정의를 "공개 요청은 v_*만"으로 명확히 한다 |
| C-07 | 03 §4 Entity Parser 출력 `{generation_candidate, reviewed_trim_candidate, market, confidence}` ↔ prompts/entity_parser.md `{brand, model, generation_code, reviewed_trim, market_code, confidence, evidence}` | 필드 이름과 구조가 다르다. Zod 스키마의 기준이 없다 | 프롬프트 출력을 Zod 정본으로 삼고 03 표를 맞춘다. evidence 인용(≤120자)은 workflow_runs.metrics에만 저장한다 → D-04 |
| C-08 | 02 머리말 "상태는 모두 enum, text 저장 금지" ↔ 02 §3 vehicles/generations/trim_mappings/publications/workflow_runs.status (text) | 원칙과 테이블 정의가 다르다 | V1은 text + CHECK(허용 값)으로 두고 머리말에 예외를 명시한다. 값 집합 → D-07 |
| C-09 | prompts/writer.md 규칙 7 "데이터 부족(리뷰 N편)" 한 문장 ↔ 03 §4 / CLAUDE.md 규칙 4 "모든 문장 인용 필수" | vote가 0인 축은 인용할 claim이 없어서 이 문장이 422가 된다 | 데이터 부족 문장은 해당 축의 claim_ids가 있을 때만 쓰고, 0편이면 섹션을 생략한다고 writer.md에 명시한다 |
| C-10 | 02 §5 check_publish_gate "각 generation의 모든 review가 MAPPED" ↔ 02 §6 Source(RESTRICTED → ARCHIVED) | ARCHIVED source의 review가 MAPPED가 아니면 그 generation은 영영 게이트를 통과하지 못한다 | 게이트 집계에서 source.status=ARCHIVED인 review를 제외한다 |
| C-11 | 기준안 §C(M1 "enum 20개"), T1.3 "12종" ↔ 02 §2(21종) | 숫자가 다르다 | 이 파일에서 정정함(§F). docs 변경은 필요 없음 |
| C-12 | 00 NODE_VERSION 20 ↔ 로컬 환경 v24 | 환경 불일치 | 해결됨(D-01에서 24 LTS로 정정) |
| C-13 | 05 §9 "비정상 전이 시도는 workflow_runs에 기록(DB 함수)" ↔ 02 §5·티켓 02 (b) "예외를 던진다" | PL/pgSQL 예외는 같은 트랜잭션의 INSERT를 롤백하므로 둘을 동시에 만족할 수 없음 | **결정됨** (2026-10-02, 00 C-13 TRANSITION_DENIAL_LOGGING): DB는 예외만 던지고, 서버 래퍼가 별도 트랜잭션으로 DENIED 기록(T3.10) |
| C-14 | 02 §3.1 UNIQUE(review_trim_id, kr_trim_id) WHERE CONFIRMED ↔ 02 §4 "해당 review의 CONFIRMED mapping"(단수) | 리뷰 트림 하나에 CONFIRMED 매핑이 여럿이면 vote가 중복되어 규칙 3·테스트 #6이 깨짐 | **결정됨** (2026-10-02, 00 C-14 MAPPING_UNIQUENESS): partial UNIQUE(review_trim_id) WHERE status='CONFIRMED' 로 대체 |
| C-15 | 티켓 03 "seed.ts가 state_transitions·app_config 적재" ↔ 계획서 §C·§F "정적 시드 정본은 0007, seed.ts는 일치 검사만" | 두 곳이 같은 데이터를 쓰면 정본이 둘이 됨 | **결정됨** (2026-10-02, 00 SEED_SCOPE): 계획서가 정본. seed.ts는 0007과 일치 검사만 하고 다르면 실패 |
| C-16 | 02 §6 content 전이표 ↔ 02 §5 APPROVAL_HASH, 04 §2 | APPROVED·SCHEDULED에서 DRAFT로 가는 전이가 없다. 승인 뒤 본문이 바뀌면(해시 불일치) 다시 승인할 길이 없어 콘텐츠가 APPROVED에 갇힌다 | DOC_CHANGE_PROPOSAL: APPROVED→DRAFT, SCHEDULED→DRAFT (HUMAN, 사유 필수)를 02 §6에 추가. 현재 구현은 우회: SCHEDULED 전에 전체 게이트를 검사해 실패 시 APPROVED 유지 |

| C-17 | CLAUDE.md "Scope: P0 / 14-day V1 only"(Targets G60·W214, out-of-scope "third-party vehicle images") ↔ 00 D-80·D-81·D-83 | Phase 2 카탈로그(약 55개 라인)와 권리 확인된 사진이 V1 범위 밖으로 막혀 있다 | DOC_CHANGE_PROPOSAL: Scope 절에 "Phase 2 (00 D-80~D-86): TIER_B catalog + Discovery layer" 항목 추가. out-of-scope의 "third-party vehicle images"를 "vehicle images except 00 D-83 sources (Commons with explicit license, OEM media images with human-checked terms)"로 바꾼다. "Targets" 문장은 "Review Intelligence (TIER_A) targets: G60, W214 + 00 TIER_A_LIST"로 <br>**결정됨** (2026-10-03): 사용자 승인으로 반영 |
| C-18 | CLAUDE.md 규칙 13 "No animations, no magazine-style cards, no vehicle photography" ↔ 00 D-82 | 구경 화면에 사진·카드가 필요하다 | DOC_CHANGE_PROPOSAL: 규칙 13을 "Review-intelligence surfaces (compare table, evidence drawer, consensus sections) stay a data product: …(현행 문구)…. Browse surfaces (/discover, hub header, garage, price ladder) may use photos (00 D-83 only), cards and infographics; no overall score/winner/recommendation anywhere; respect prefers-reduced-motion."로 나눈다 <br>**결정됨** (2026-10-03): 사용자 승인으로 반영 |
| C-19 | docs/01_PRD 대상 사용자(구매 예정자)·화면 목록, docs/04_SCREENS 공개 화면 4개 ↔ 00 D-80~D-85 | 구경형 사용자, /discover·/garage 화면이 없다 | DOC_CHANGE_PROPOSAL: 01에 "구경형 사용자(구매 의도 낮음)"와 Discovery KPI(SAVE·NEXT_CAR·세션 깊이·Garage 재방문, 기준값은 첫 트래픽 후)를 추가. 04 §1에 /discover·/garage와 허브 상단 구성(사진·가격 사다리·제원·리뷰 링크·다음 차·♡) 추가 <br>**결정됨** (2026-10-03): 사용자 승인으로 반영 |
| C-20 | docs/02_DATA_MODEL assets "rights_status = OWN만", 이벤트 이름 5개 ↔ 00 D-83·D-85 | 차량 사진·Garage·Discovery 이벤트를 담을 곳이 없다 | DOC_CHANGE_PROPOSAL: assets는 그대로 두고 vehicle_images(출처·라이선스·human_checked), discovery_edges, garage_items(visitor_key_hash) 테이블과 이벤트 이름(DISCOVER_VIEW·CARD_IMPRESSION·SAVE·UNSAVE·NEXT_CAR_CLICK·GARAGE_VIEW)을 02 §3·§4에 추가. 05에 사진 권리 절(00 D-83) 추가 <br>**결정됨** (2026-10-03): 사용자 승인으로 반영 |
DOC_CHANGE_PROPOSAL: C-01~C-10, C-16, C-17~C-20의 "권고 해결"이 곧 docs/00~05와 prompts에 대한 변경 제안이다. CC는 이 문서들을 수정하지 않는다.

## M. 14일 V1을 막을 수 있는 위험

| # | 위험 | 영향 | 완화 |
|---|---|---|---|
| R1 | C-02·C-03 미해결 시 transition()/게이트 설계를 확정할 수 없음 | Session 2 전체 블록 | Session 2 전에 D-08과 C-01·C-03 결정 |
| R2 | 게이트 테스트(티켓 02 d·f)에 독립 소스 8, 국가 2, FACT 70%, MAPPED 100%, 신선도를 모두 만족하는 SQL 픽스처가 필요함 | Session 2 작업량이 커짐 | 게이트 항목별 최소 픽스처 함수 하나(`tests/helpers`)를 만들어 재사용 |
| R3 | 실제 데이터 부족: trims_kr·sources가 비어 있음. generation당 독립 소스 8개와 FACT 70%를 채우는 데 사람 시간이 4h를 넘을 수 있음 | Session 10 Go 판정 실패 | T3.1·T3.2를 Session 1~3 동안 병행. 소스 선정 시 rights 판정 미리 |
| R4 | ARTICLE fetch 실패율(robots, paywall, JS 렌더링)이 높으면 MANUAL_TEXT 입력이 사람 시간을 잡아먹음 | 사람 시간 KPI | 소스 선정 단계에서 fetch 가능 여부 확인 |
| R5 | Extractor 수정·거부율 >30% | 14일 Pivot | 실제 소스 1개로 일찍 확인(T4.8), 프롬프트 version 비교 |
| R6 | Docker 미실행·Node 버전 차이 | Session 2부터 로컬 DB 테스트 불가 | J 항목 선처리 |
| R7 | 원격 저장소 없음 | PR 단위 리뷰·rollback 불가 | Session 1 전에 GitHub 연결 |
| R8 | D-11(단가) 미정이면 cost_usd를 기록할 수 없음 | 규칙 11 위반 | Session 4 전에 결정 |

## N. V1 완료 보고 (2026-10-03 기준)

### Claude Code 몫 (S1~S10) — 완료
- 세션별 PR(스택): S3 #22 · S4 #23 · S5 #24 · S6 #25 · S7 #26 · S8 #27 · S9 #28 · S10(이 브랜치). 머지는 사람이 순서대로.
- 마지막 로컬 검증(S10, db reset 직후): pgTAP 156 · unit 130 · DB 35 · E2E 19(S9 기준) · build · check:bundle 0 hits.
- 출시 테스트 1~13 대응: 4(해시) · 8(미인용 422) · 9(번들 키) · 13(evidence 제거) S9, 나머지는 S2~S8 (§I).
- 열린 DOC_CONFLICT/제안: C-16(APPROVED·SCHEDULED→DRAFT 전이 없음, §L).

### 사람 몫 — 남음 (V1 완료 조건)
| 조건 | 상태 | 할 일 |
|---|---|---|
| 원격 스키마 | 완료 (2026-10-03, 0001~0017) | — |
| 운영 배포 | 완료 (2026-10-03) https://carlens-pi.vercel.app · Vercel env 9개(Secret 3개 Production 전용) · Supabase Site URL/Redirect `/**`/가입 차단 · ADMIN 1명 로그인 확인 | — |
| KR 트림 시드 (T3.1) | 완료 (2026-10-03, 사람이 실행) G60 13·W214 9, 공식 가격표 출처 2개, 가격 G60 13행. W214 가격은 D-35(VAT 표기 없음)로 빈칸 | W214 VAT 확인, BMW i5·AMG E 53 범위 결정 |
| G60/W214 compare가 check_publish_gate 통과해 PUBLISHED | 미완 (로컬 `/compare/g60-vs-w214` 404: 실데이터 없음) | T3.1 트림 CSV, T3.2 소스 16개, T4.8 API 키 → T10.1~T10.4 → README 3절 push → 배포 → `/admin/publish`에서 승인·게시 |
| 차량 1대당 사람 시간 계산 | 도구 완료, 값은 운영 데이터 필요 | 게시 후 운영 SQL Editor에서 `scripts/report-human-time.sql` 실행 → 결과를 이 절에 기록(목표 ≤4h) |
| 14일 Go/Pivot/No-Go (01 §6) | 미완 | T10.8 판정을 §E에 기록 |

결과 기록란 (사람이 채움): G60 __ h · W214 __ h · compare 게시일 ____ · 판정 ____

## O. Phase 2 — Discovery·카탈로그 (2026-10-03 계획, 승인됨)

근거: 00 D-80~D-86(사용자 선택 2026-10-03), 리서치 보고서(Discover → Vehicle Hub → Save → Next Car → Dream Garage → Compare → Review Intelligence).
원칙: 리뷰 합의(V1) 불변식은 그대로다(HUMAN 승인, 근거 체인, 결정적 합의, 게이트). 구경 레이어는 승인·검증된 데이터만 조합하고 새 사실을 만들지 않는다.

### 시작 조건 (사람)
1. ~~§L C-17~C-20 반영~~ 완료(2026-10-03, 사용자 승인).
2. ~~TIER_A_LIST~~ 확정(00 D-87). 남은 DECISION_NEEDED: CATALOG_LINE_EXPANSION(“X 라인” 등을 모델 목록으로 확정, S12에서 공식 가격표 기준 초안 → 사람 확인).
3. V1 실데이터(T10.1~T10.4)는 병행한다. Phase 2가 V1 게시를 막지 않는다.

### 세션
| 세션 | 목표 | 산출물 | 완료 조건 |
|---|---|---|---|
| S11 카탈로그 스키마 | 차종 티어·사진·다음 차·Garage 저장 구조 | 마이그레이션 0018(vehicles.tier, vehicle_images, discovery_edges, garage_items, 이벤트 이름 확장 SAVE·UNSAVE·NEXT_CAR_CLICK·DISCOVER_VIEW·CARD_IMPRESSION·GARAGE_VIEW), v_discover_cards·v_vehicle_images·v_discovery_next 공개 뷰, pgTAP(anon은 human_checked 사진만, garage는 서버만), Zod | pgTAP·unit 녹색, 기존 V1 테스트 무변경 통과 |
| ↳ S11 결과 | done (2026-10-03, 브랜치 v1/s11-catalog-schema) | 0018: vehicles.tier, generations.listed_at·listed_by(D-88), vehicle_images(사람만 human_checked, 트리거), discovery_edges, garage_items(서비스 롤 전용), event_name +8, browse_current_prices(내부), v_discover_cards·v_vehicle_images·v_discovery_next. pgTAP 130(16), 080 허용 목록 갱신. Zod catalog.ts(+test), enums, 00 D-88·D-89, vehicles.csv tier(5시리즈·E클래스·ES = TIER_A), 타입 재생성 | pgTAP PASS · unit 135 · DB 37 · build · check:bundle 0. UI 변경 없음(스크린샷 생략) |
| S12 카탈로그 데이터 | 55개 라인 → 모델·세대 확정, 국내 트림·가격, 사진 | seed CSV(vehicles·generations·trims_kr 확장, vehicle_images, discovery_edges). 가격은 브랜드별 공식 가격표를 S10처럼 대조(사람이 받은 PDF·공식 링크 sha256), 사진은 Commons 라이선스 확인 + human_checked는 사람이 | 시드 로컬 2회 실행 무중복, 모든 가격 행 출처·verified_at, 렌더링 사진 100% human_checked |
| ↳ S12 결과 | done (2026-10-04, 브랜치 v1/s12-catalog-data, S13 위) | scripts/catalog/build_catalog_csv.py(재실행해도 같은 결과) → brands 10·segments 11(편집 분류)·vehicles 71·generations 70·KR 트림 262(+240). 가격 118행 = G60 13 + BMW 74(9월 가격표, VAT 포함, sha256 대조, verified) + 랜드로버 31(260408 가격표, VAT 포함, 미확인). 나머지 브랜드 공식 표시 가격은 price_observed*만(D-35). 사진 30장(Commons, 미확인), 다음 차 194개(같은 차급·가까운 가격 최대 3, 초안). 근거 docs/research/catalog_kr_2026-10.md. 화면 docs/screens/S12(로컬에서 가격 있는 세대만 공개·사진 확인 처리 후 촬영) | unit 139 · DB 42 · E2E s07·s13 통과 · 시드 2회 무중복 |
| S13 구경 화면 | /discover, 차량 허브 상단(사진·가격 사다리·제원·리뷰 링크), 다음 차, ♡ 저장, /garage | 페이지·Route Handler(garage), 디자인 토큰, 반응형(390px), 접근성(대비·키보드·reduced-motion) | E2E: discover→허브→저장→garage 재방문 유지→compare 이동, 이벤트 행 기록, 사진 출처 표기, before/after 스크린샷 |
| ↳ S13 결과 | done (2026-10-04, 브랜치 v1/s13-discover, S11 위) | 0019 v_browse_hub. /discover(브랜드·차체·가격대 칩+결과 수, 중립 정렬), 차량 허브 상단(사진 갤러리·출처 표기, 가격 사다리 SVG+표, 다음 차, ♡), /garage(익명 저장, 두 대 나란히 — 승자 없음), / → /discover, /admin/catalog(ADMIN 공개, 편집자 사진 확인), /api/v1/garage, Discovery 이벤트 수집, seed: vehicle_images.csv·discovery_edges.csv 로더. 벤치마크 docs/research/benchmark_discovery_2026-10.md | unit 138 · DB 42 · E2E 21(s13 2개 포함) · pgTAP PASS · build · bundle 0. 고친 것: proxy matcher에 /discover·/garage 누락(세션 분리), human-time 테스트 실행 간 간섭 |
| S14a TIER_A 소스 후보 | TIER_A_LIST 차종의 소스 후보 | sources.csv(차종당 기사 ≥8·영상 ≥2·국가 ≥2, URL 열람 확인), 사람 검수 흐름 | 소스 후보 PR, 사람 진행 체크리스트 |
| ↳ S14a 결과 | done (2026-10-04, #40) | docs/research/sources_tier_a_2026-10.md → sources.csv 활성 129행(10개 차종, 예비 행 주석, rights UNKNOWN) | 사람: /admin/sources에서 권리 확인 → 수집·추출 |
| S14 영상 → claim → 합의 카드 | 유튜브 리뷰를 타임스탬프 근거 claim으로, 합의가 바뀌면 카드도 갱신 | prompts/sessions/14_video_claims.md (2026-10-04 사용자 승인, 권장 범위: 사람 메모 + oEmbed + click-to-load 임베드 + 결정적 합의 카드). 영상 이해 자동화는 docs/strategy/video_understanding_options.md 결정 후 | 티켓의 완료 조건 |
| ↳ S14 결과 | done (2026-10-04, 브랜치 v1/s14-video-claims) | 유튜브 URL 정규화(watch·youtu.be·shorts·m.·embed → watch?v=ID, packages/schemas/video.ts)와 oEmbed 제목·채널(실패 시 직접 입력해야 등록), 시청 노트 편집기(mm:ss/h:mm:ss 줄 파싱, 줄 번호 오류, 실시간 확인), 추출기 1.1.0(노트 줄 → TIMESTAMP 근거 + watch?v=ID&t=Ns, excerpt=사람 메모 줄, 시간 없는 줄 → NEEDS_HUMAN), Claim Review·공개 근거 서랍에 '채널 · 02:31 ↗'(클릭 후에만 youtube-nocookie 재생, SOURCE_CLICK kind=VIDEO_TIMESTAMP), 합의 카드 /cars/{b}/{m}/consensus-card.svg·.png(v_consensus_latest만, 게시 차량만, noindex, og:image). 마이그레이션 없음 | unit 152 · DB 51 · pgTAP PASS · E2E 25(s14 2 신규) · build · bundle 0. 고친 것: 금지어 검사가 카드의 '(총점·순위 없음)' 문구를 잡음 → 문구 제거 |
| S15 KPI·배포 | Discovery 지표와 운영 | 지표 SQL(SAVE rate, NEXT_CAR rate, 세션당 차종 수, Garage 재방문), sitemap에 TIER_B 허브 포함(게시 상태 규칙 정의 후), 배포 | 운영 배포·점검, 지표 SQL 결과 |

### 위험
- 사진 권리: Commons에 국내 사양·최신 연식 사진이 없을 수 있다 → 사진 없는 카드(자체 실루엣·타이포)로 대체, 추정 금지.
- 가격표 수집량: 브랜드 9곳의 공식 가격표를 사람이 받아야 한다(벤츠처럼 터미널 다운로드를 막는 사이트).
- TIER_B 허브가 "리뷰 사이트"처럼 보이는 오해 → 화면에 "리뷰 분석 준비 중"과 링크만, 요약·평가 금지.
- 범위 팽창: 계정·공유 Garage·개인화 추천·AI 카피는 Phase 2에도 넣지 않는다(리서치 보고서 P2).

### 2026-10-05 수익화 기반 (v1/p2-monetization-groundwork)
- 전략: docs/strategy/monetization_reverse.md (수익 모델 조사·역산·격차·태스크). 첫 수익 후보는 수입사 광고·시승 연결이나 결정 전(DECISION_NEEDED: MONETIZATION_MODEL_P1, AD_PLACEMENT_POLICY, SPONSOR_DISCLOSURE, OUTREACH_TRAFFIC_FLOOR). 리드·중개·금융·데이터 판매는 범위 밖(DOC_CHANGE_PROPOSAL, 권장: 하지 않음).
- done: 브랜드 페이지 /cars/{brand}(공개 차종·공식 가격 지도·시승 링크, sitemap 포함, 허브 경로에서 링크), /admin/growth 브랜드별 관심(세션 수, 내부 전용). 마이그레이션 없음.
- DOC_CHANGE_PROPOSAL: 04_SCREENS에 브랜드 페이지 추가. garage_items.source_surface에 'BRAND' 없음 → 브랜드 페이지에서 저장하면 surface가 null로 남음(필요하면 다음 마이그레이션에서 추가).
- next: 조건 랜딩 페이지(04 화면 추가 제안), 가격 변동 이력(새 공개 view → 원격 push 확인 필요), 미디어 킷 요약.
- done (v1/p2-theme-pages): 조건 페이지 /discover/{theme} 9개(전기차·하이브리드·1억 이하 SUV·1억 5천 이상·세단·SUV·7천 이하·7천~1억·전기 SUV). 규칙은 lib/public/themes.ts 하나(구경하기 줄과 공유), 시작 가격 순(순위 아님 명시), 최소 3대 미만이면 noindex·sitemap 제외. DOC_CHANGE_PROPOSAL: 04_SCREENS에 조건 페이지 추가.

## P. AI 네이티브 운영 체계 (2026-10-04, 오너 요청)

근거: goal/intent.md(오너 의도), docs/strategy/ai_native_operating_system.md(비교 분석·권장안).

| 구성 | 상태 | 내용 |
|---|---|---|
| `/coach` (.claude/commands/coach.md) | 완료 | 의도·목표·교훈·growth-report·열린 PR을 읽고 사람 결정 3 / Claude 실행 3을 고른다. 승인·게시·공개·원격 쓰기·머지·키 입력은 하지 않는다 |
| `scripts/ops/growth-report.ts` | 완료 | 읽기 전용. TIER_A 게이트 공백, 구경 준비도, 수요(열람·저장·다음 차·나란히 본 조합), 다음 할 일 점수. SYNTHETIC 제외 |
| `goal/intent.md` | 완료 | 오너가 직접 말한 의도만 날짜와 함께 |
| snap 품질 점검 | 완료 | 스크린샷 때 깨진 이미지·로딩 미완료·가로 넘침·금지 표현을 README에 기록 |
| TIER_A 소스 조사 | 진행 | 10개 차종, 서브에이전트 5개 병렬 → docs/research/sources_tier_a_2026-10.md → scripts/catalog/sources_from_research.py로 sources.csv |
| 아침 루틴(예약, 읽기 전용) | 제안 | 2주 뒤, 오너 승인 후 |
| Ops 코파일럿(/admin 검수 보조) | 제안 | 30일, 첫 기능 = 검수 순서 추천 + 근거 문단 하이라이트 |
| 교차 구매 그래프 B2B 리포트 | 제안 | 표본 하한(DECISION_NEEDED: CROSS_SHOP_MIN_SESSIONS, 권장 30) 뒤, 30일 인터뷰 게이트 |


### 2026-10-04 아침 상태 (운영 레이어 세션 마감)
- done: TIER_A 10개 차종 소스 리서치 → sources.csv. 활성 129행, 예비 행 주석, rights UNKNOWN. 로컬 시드 검증: editor sources 155. 통합 PR #40에 S11·S13·S12·운영 레이어를 묶음(#37–#39 대체).
- next: 오너가 #40을 머지 → 원격 0018·0019 dry-run 후 push → 원격 시드 → /admin/catalog에서 세대 공개·사진 확인 → 차종 1개로 소스 권리 확인과 추출 품질 점검.
- blocked: D-90(VAT 표기 없는 가격), 교차 구매 집계 표본 하한, 렉서스 ES 8세대 국내 시승기(10-13 출시 이후).

### 2026-10-04 D-90 반영
- done: 사용자 결정(공개). 0020 vat_status, 구경 뷰 라벨, 리뷰 분석 허브는 VAT 명시 가격만. trims_kr NOT_STATED 123행(벤츠 S·GLA·GLB·GLC·GLE, 아우디, 포르쉐, 테슬라, 렉서스 NX·RX, 볼보 XC40·60·90·S90, 지프). 제외 12행(렉서스 ES 사전계약가, 볼보 EX30 세제혜택가, EX90·ES90 트림명 없음).
- done: 원격 0020 push(머지 전, 2026-10-04). W214 E-Class 9행도 사용자 결정으로 NOT_STATED 추가(261002·0910 가격표 동일). 리뷰 분석 허브에는 W214 가격이 나오지 않는다(D-90).
- next: #43 머지 → 원격 시드 재실행(가격 +132) → /admin/catalog 공개.

### 2026-10-04 사진 (D-83 개정 · D-91)
- done: 공개 세대 53개에 Commons 후보 106장(#46). "CC BY-SA 3.0 de" 허용(D-83 개정). 확인한 사진은 서버가 vehicle-images 버킷에 1600·800px로 복사(D-91, 0021). 확인 시 응답 뒤(after) 복사하고, /admin/catalog에서 남은 사진을 일괄 복사하는 버튼을 둔다.
- next: 원격 0021 push(머지 전) → 머지 → 사람이 사진 확인 → 3.0 de 사진으로 부분변경 의심 세대(EQE, EQS SUV, GLE, X1, X6, i4, iX3) 후보 보강.

### 2026-10-05 공개 화면 품질 점검 (운영 4a7320c 기준)
- 점검: 10개 경로 × 1280/390. 상태 코드·가로 넘침·깨진 이미지·금지어·스크립트 오류 0. 캐시 응답 TTFB 약 0.85초.
- done (v1/p2-public-qa): 제원 출처 링크(트림마다 다른 URL이면 트림 이름 아래 "출처 ↗", 하나면 표 아래 하나)·트림 칸 고정·최소 폭, 다음 차 카드에 차체 실루엣, 가격 사다리 점 겹침은 위 줄로, 상단 메뉴 44px·"모두 보기" 44px, 공유 이미지(/cars/{b}/{m}/share-card.png, /discover/share-card.png, 1200×630, 공식 가격·차체 일러스트만, 점수·순위 없음) + metadataBase + twitter summary_large_image. 마이그레이션 없음.
- next: 사람 사진 확인(리뷰 시트) → TIER_A 리뷰 파이프라인.
- 참고: 로컬 개발 서버는 `-H 127.0.0.1`로 띄워야 하이드레이션된다(`pnpm dev`로 띄우면 127.0.0.1 접속 시 HMR 소켓 실패·상호작용 없음). E2E는 playwright 설정의 webServer를 쓴다.

### 2026-10-05 리뷰 검토 보조 (v1/p2-review-assist)
- done: /admin/claims 상세에 검토 보조. 고정 규칙(lib/claims/assist.ts, 모델 호출 없음)으로 claim마다 확인 항목 표시(근거 없음·원문 발췌가 근거 문단에 없음·의견인데 극성 없음·같은 리뷰 같은 항목 중복·FACT는 사실 확인 필요·트림 의존). 순서: 대기 중 근거 없음 → 원문 대조 필요 → 나머지(모델 확신도 낮은 것 먼저) → 결정된 claim. 근거 문단 전체를 보여 주고 원문 발췌 위치를 노란색으로 표시. "걸리는 점 없는 N개만 선택" 버튼(승인은 여전히 사람이 누름). 마이그레이션 없음.
- next: 사람이 TIER_A 소스 권리 확인 → 추출 → 이 화면에서 검토.

### 2026-10-05 AI 추천 대표 사진 (v1/p2-ai-photo-picks)
- 사용자 결정: "AI 추천 + 한 번 클릭"(D-83 유지: 공개는 사람이 이름으로 확정). Claude가 63개 세대 대표 후보를 직접 보고 1장씩 고름(apps/web/src/lib/catalog/photo-picks.ts, 주의 메모 포함). 디펜더·XC90은 새 Commons 후보로 교체(docs/research/photos_commons_2026-10c.csv, verify_commons 통과).
- 검수 시트: "AI 추천 대표 사진 N장 모두 공개" → 확인 단계 → 번호판 자동 감지(D-97) → 확인 → 1600/800 복사.
- 사람: PR 머지 → 원격 시드(새 사진 2행) → 버튼 한 번. 바꾸고 싶은 대표 사진은 /admin/catalog에서 확인 취소 후 다른 사진 확인.

## Q. Phase 3-1 — 구경·영상·제휴 층 + 광고 방화벽 (2026-10-05, 사용자 승인: 수익화 범위 확장)
| PR | 범위 | 상태 |
|---|---|---|
| ① 문서 | PRODUCT.md 신설, CLAUDE.md 범위 개정·포인터, D-98~D-103, 04_SCREENS 개정 제안(docs/proposals/), 수익화 문서 DECISION_NEEDED 3건 결정 | #73 |
| ② 데이터·안전장치 | 0024 dealer_channels·ad_slots + v_* + RLS, pgTAP 170, scripts/import-offline-claims.ts | #74 (원격 0024 push 필요) |
| ③ 화면 | /partners/dealers, 광고 슬롯 컴포넌트(hub_footer·brand_footer·partners), 방화벽 E2E, scripts/make-video-scenes.ts | #75 |
| ④ 정리 | E2E 계정 spec별 분리 + 매직링크 1회 사용, s06 하이드레이션 대기, PR #38·#39 닫음(2026-10-05), 시드 --prune(withdrawn_at, 복원) + seed_runs 기록, 번호판 시드 조회 일괄화 | 완료(전체 E2E 38 통과) |
- DECISION_NEEDED: OUTREACH_TRAFFIC_FLOOR, PHASE3_GATE_VALUES. DOC_CHANGE_PROPOSAL: docs/proposals/04_SCREENS_change_2026-10.md.
- 원격 시드 이후: `pnpm seed -- --allow-remote --prune` 로 후보에서 빠진 사진(타이칸 Hanoi 2장 등)을 철회 표시.

## R. Phase 3-2 — 딜러 탭 가동 + 영상 파이프라인 1단계 (2026-10-05)
| 영역 | 내용 | 상태 |
|---|---|---|
| A 딜러 탭 | dealer_channels.csv·ad_slots.csv(헤더만) + 시드 로더, /admin/partners(공개·위치·브랜드 배정, 기간 만료 표시), /partners/dealers 상단 고정 문구, /partners 딜러·튜닝샵 광고 안내, 헤더 "제휴·광고 문의" 버튼(모든 폭), 금지어 추천 딜러·베스트 딜러 | 완료 |
| B 영상 | scripts/video/(scenes 4형식 · render-frames · assemble.sh · describe · verify), 5시리즈·E클래스 × 3형식 = 6개 검증 통과(로컬, 미커밋 dist/), 스크린샷 docs/screens/P3-2/ | 완료 |
| C 문서 | D-104~D-106(D-103은 P3-1에서 이미 PHASE3_GATE_STRUCTURE로 사용 → 번호 하나씩 뒤로, DOC_CONFLICT 보고), CLAUDE.md 영상 라이브러리 줄, Remotion 조사 | 완료 |
- DECISION_NEEDED: LEGAL_REVIEW_DEALER_TERMS, VIDEO_LIBRARY, (기존) OUTREACH_TRAFFIC_FLOOR, PHASE3_GATE_VALUES.
- 랜드로버: 트림 31개 가격은 있으나 official_source_url·verified_at이 비어 공개 조건 미충족. 사람이 landrover.co.kr 공식 가격 페이지 URL을 확인해 주면 채운다(이 환경은 DNS 차단).

## S. Phase 3 백로그 대응표 (Claude outputs/carlens_phase3_task_backlog_2026-10-05.md의 ID 그대로)
| ID | 상태 | 근거 |
|---|---|---|
| A3 | 완료 | scripts/import-offline-claims.ts + apps/web/src/lib/agents/offline.ts, DB 테스트 2(#74). 통과분은 EXTRACTED(검수 대기) — 백로그의 NEEDS_REVIEW에 해당, 이 저장소의 claim 상태 이름은 EXTRACTED |
| B1 | 완료 | PRODUCT.md, CLAUDE.md "판단이 흔들리면 PRODUCT.md"(#73) |
| B2 | 완료 | D-98~D-106은 #73·#79의 master 행이 정본이고, 백로그 B2의 명칭(D-103 PHASE3_ENTRY, D-104 DEALER_AD_LIVE, D-105 VIDEO_TOOLCHAIN_V1, D-106 VIDEO_PAID_REVIEW)은 제안으로 본다. 값 차이: D-99는 master가 "광고 명시·우열 단정 금지·최종 문구는 사용자 확정"까지이고 백로그는 "법령에 맞게 운영, 문제 확인 시 중단·정산"을 포함 → D-107(LEGAL_SAFE_OPERATION, 2026-10-06 사용자 정정)로 보완. D-106은 master가 "결정 전 금지(조사만)"이고 백로그는 "1단계 10편 이후 유료 도구 검토" 조건 → D-110으로 보완. DOC_CONFLICT는 master 행 정본, 2026-10-05 해소(D-107·D-109·D-110) |
| B3 | 완료 | docs/proposals/04_SCREENS_change_2026-10.md(#73). 영상 탭은 트랙 E(Lovable) 결정 후 추가 제안 |
| B4 | 완료 | monetization_reverse.md 3건 결정, 트래픽 기준 미결(#73) |
| B5 | 완료 | CLAUDE.md 영상 라이브러리·ffmpeg 줄(#79) |
| B6 | 완료 | 이 표 |
| C1 | 완료 | 0024 + pgTAP 170(#74), 원격 반영 완료 |
| C2 | 완료 | tests/e2e/ads-firewall.spec.ts, 일부러 넣은 광고 2건 검출 확인(#75) |
| C3 | 완료 | supabase/seed/dealer_channels.csv(헤더만) + 시드 검증(https·UTM 금지)(#79) |
| C4 | 완료 | /admin/partners + E2E admin-partners(#79) |
| C5 | 완료 | 추천 딜러·베스트 딜러(#79) + 인기 딜러(이번) |
| C7 | 완료 | /partners 딜러·튜닝샵 광고 안내(#79) + 관련 법령에 맞춘 운영 문장('광고' 표기·광고주 출처·단정 금지·변경·중단 시 정산)(이번, D-107 LEGAL_SAFE_OPERATION) |
| D1~D7 | 완료 | ffmpeg 9.0.2, scripts/video/, 6개 영상 검증, Remotion 조사(#79) |
| F1 | 완료 | PR #38·#39 닫음 |
| F2 | 충족(2026-10-06, F2-1 후) | 계정 분리(#76). 2026-10-05 1차 측정: 1회차 1 실패(기록 덮어써짐), 2회차 40/40, 3회차 2 실패(dev 서버 중단 연결 거부 + s14 시간 초과). 2026-10-06 재측정(PR #82, 7e965f2, 41개): 1회차 41/41 통과(6.9분), 2회차 41/41 통과(6.8분), 3회차 1 실패·37 통과·3 미실행(6.3분) — 실패 s08-evidence-events.spec.ts:43 "evidence API: locator, source and paraphrase only": evidence[0].locator_type 기대 PARAGRAPH, 실제 TIMESTAMP. 누적된 s14 영상 후기의 근거가 먼저 잡히는 테스트 데이터 순서 의존으로 보임. 3회 연속 통과가 아니므로 미충족. 머지 차단 사유 아님 → F2-1 |
| F2-1 | 완료 | 2026-10-06: ① s08 근거 API 테스트가 "첫 공개 claim" 대신 문단(PARAGRAPH) 근거를 가진 G60 공개 claim을 고름(s14 영상 claim이 먼저 잡히던 순서 의존 제거, 긴 `in` 목록으로 URL이 길어지던 문제도 피함) ② 테스트용 dev 서버 힙 6GB(playwright.config webServer env) — 이후 서버 중단 없음 ③ ads-firewall FIXTURE: 하이드레이션이 끝난 뒤(React fiber 키 확인) 광고를 심고, 방화벽 검사는 재시도 없는 개수 확인. 로그의 차종 허브 "Hydration failed"는 이 테스트가 하이드레이션 전에 DOM을 건드려 생긴 것이었음(앱 불일치 아님). s14 시간 초과는 재현되지 않음. 측정: 수정 중 1차 43/39+1실패(s08 URL 길이)/중단, 2차 43/43/42+1실패(FIXTURE), 최종 3회 연속 43/43·43/43·43/43(7.8·8.2·7.3분), Hydration 오류 0 |
| F3 | 완료 | seed --prune + seed_runs + DB 테스트(#76), 원격에서 타이칸 Hanoi 2장 철회 확인 |
| 나머지 | 사람·Lovable | A1·A2·A4~A7, C6·C8(D-107로 결정), D8·D9, E1~E9, F4·F5 |
- DECISION_NEEDED 종결(2026-10-05): PHASE3_GATE_VALUES → D-109, LEGAL_REVIEW_DEALER_TERMS → D-107, VIDEO_LIBRARY → D-110. 남은 것: OUTREACH_TRAFFIC_FLOOR.

## T. Phase 3-3 — 운영 안전장치 + 영상 뷰 (2026-10-06, 백로그 F6~F10, D-111~D-114)
| ID | 상태 | 근거 |
|---|---|---|
| F6 | 완료 | docs/ops/DEFECT_CLASSES.md(D-111). D1·D4는 장치 있음, D2·D3는 없음(미해결) |
| F7 | 완료(수동 실행) | scripts/ops/deploy-lag.ts, `pnpm ops:deploy-lag`. 운영 커밋은 GitHub deployments(Vercel 연동, Production 최신 success)에서 읽음. 2026-10-06 실행: master cf77bb4 = 운영 cf77bb4, 0커밋 뒤처짐 → exit 0. `--assume-live 7eb280d`로 9커밋 뒤처짐 → exit 1 확인. 제안(미구현): /api/v1/version이 VERCEL_GIT_COMMIT_SHA를 돌려주면 운영 URL에서 직접 확인 가능 |
| F8 | 완료(주기 실행 미설정) | 0025 source_link_checks + v_source_link_status, scripts/ops/link-liveness.ts, `pnpm ops:links`. 허브의 공식 가격표·공식 제원·사진 출처 옆에 "출처 확인 중" 배지(FAILED만). 2026-10-06 시드 기준(--from-seed) 476개: OK 432, FAILED 0, UNVERIFIED 44(아우디·볼보·지프·테슬라 403, 벤츠·BMW 일부 시간 초과). 로컬 DB 기준 4개(합성 데이터) 모두 FAILED·기록 확인. 원격 DB 실행은 미실행(서비스 키 필요, 사용자 실행) |
| F9 | 완료 | scripts/ops/honesty-guard.ts + .githooks/pre-commit + `prepare`(core.hooksPath 설정, CI·Vercel에서는 건너뜀). 새 의존성 없음. 단위 테스트 18개 |
| F10 | 완료 | 0025 vehicle_videos(YouTube 영상·채널 URL만, 저장 시 정규화) + v_vehicle_videos + RLS, supabase/seed/vehicle_videos.csv(헤더만), pgTAP 180. /admin 공개 토글과 시드 로더는 다음 티켓 |
| F2-1 | 완료 | (§S) 2026-10-06 전체 E2E 3회 연속 43/43 |
- D-112 해석(2026-10-06 사용자 승인, 권장안): 배지는 FAILED(페이지 없음)에만 붙이고, UNVERIFIED(봇 차단·시간 초과)는 점검 출력에만 남긴다.
- 0025 원격 반영 완료(2026-10-06, 사용자 승인 후 `supabase db push`).
- 다음: 출처 검사 주 1회 자동 실행(GitHub Actions 등, 키는 사용자가 등록), vehicle_videos 공개 토글·시드 로더, D2·D3 장치.

## U. 영상 로드맵 — 데이터 영상 → 기술 해설 시리즈 (2026-10-06, D-115, Claude outputs/carlens_video_tech_explainer_plan_2026-10-06.md)
| ID | 태스크 | 선행 | 담당 |
|---|---|---|---|
| V1 | 1단계 영상 6편 생성·검수·업로드 (기존 Y16~Y18) | P3-2 머지 | 사람 + Claude Code |
| V2 | `v_vehicle_videos` 뷰와 허브 영상 탭 (기존 P3-3, E4) | V1 | Claude Code + Lovable |
| V3 | 영상 설명문에 차종 허브 링크, 영상마다 "이 영상의 출처" 항목 | V2 | Claude Code |
| V4 | 기술 해설 시리즈 주제 목록 10개 + 주제별 출처(공식 자료·표준) 확인표 | V1 10편 이후 | Cowork 초안 → 사람 검수 |
| V5 | 생성형 영상·음성 도구 선택(비용·약관·상업 이용 조건은 공식 문서로 확인) | V4, D-110 | 사용자 결정 |
| V6 | 기술 해설 대본 형식(장면·자막·출처 줄) 사양과 verify 검사 확장 | V5 | Claude Code |
- V1 진행(2026-10-06): 운영 공개 데이터로 G60·W214 × 가격·제원·사진 6편 생성, verify 6편 통과(사진 2편은 길이 경고). 업로드 검수표 dist/video/UPLOAD_CHECKLIST.md(git 제외). 고친 것: 출처 장면을 사이트별 한 줄로(페이지 12개가 12줄로 반복되던 문제), 설명문 AI 제작 문장을 형식별 실제 자료로(가격 영상에 쓰지 않은 리뷰 분석이 적혀 있던 문제), assemble.sh Windows 경로. 남은 것: 사람 검수·업로드.
- V2 완료(2026-10-06): 시드 로더(vehicle_videos.csv → 확인 전·비공개로 들어감, URL은 DB 정규화 함수로 같은 영상 합침, YouTube 외 거부), /admin/videos(ADMIN이 "확인했고 공개하기" → checked_by·checked_at·listed_at 기록, 편집자는 보기만), 차종 허브 "영상" 섹션(링크만, 국내 → 해외 → 제목 순, 임베드·썸네일 없음). E2E hub-videos. 남은 것: V1 업로드 후 영상 URL을 CSV에 넣고 공개.
- 업로드는 자동화하지 않는다. 파이프라인은 생성과 검수표 점검까지만 하고, 업로드는 사람이 한다.
- V1 보류(2026-10-06, 사용자): 6편은 정지 프레임을 이어 붙인 수준이라 허브에 노출하지 않는다(vehicle_videos.csv 비움). 외부 AI 인포그래픽(LilysAI 등) 삽입은 D-73·D-83과 충돌해 쓰지 않는다.
- 데이터 카드 시도·제거(2026-10-06): 영상 대신 허브에 공개 뷰로 그리는 가격·제원 카드(S15)를 두 차례 디자인(기본, 미니멀 흑백)까지 만들었으나 사용자 판단으로 품질 미달 → 제거. 커밋 fd2c5bd·8032b03·9529bae·94c7438을 revert(84ae2e2~8ede073). 관련 티켓·D-118·0029 뷰 변경·스크린샷 모두 함께 빠짐. 영상 파이프라인은 제원 확인일을 다시 seed CSV에서 읽는다.

## V. 제네시스 추가 (2026-10-06, D-116, 사용자 승인: 범위 확장)
| 항목 | 상태 | 근거 |
|---|---|---|
| 차종·세대 | 완료 | GV60·G70·G80·GV70·GV80·G90, TIER_B, 세대 코드 "현행"(공식 페이지에 코드 없음). 파생 모델(마그마·슈팅브레이크·일렉트리파이드·블랙·쿠페·LWB)은 제외 |
| 가격 | 완료 | genesis.com 다운로드 센터 2026-10 가격표 6종, "판매가격 공급가액(부가세)" = VAT 포함 명시 → INCLUDED_STATED. 모델당 "기본 모델" 1행(엔진·구동·인승 변경은 옵션이라 제외, D-35). GV60은 세제 혜택 적용 전 가격(D-90) |
| 사진 | 후보 | docs/research/photos_commons_2026-10d.csv 22장(Commons API로 라이선스·폭 재확인 22/22). 번호판 표시 22행(상자 4장, 나머지는 번호판 없음·업로더가 가림·전시 표지). 대표 사진 후보 선택 6개(`photo-picks.ts`). 공개는 사람이 검수 시트에서 확정 |
| 다음 차 | 완료(초안) | build_catalog_csv.py 규칙(같은 차급·시작 가격 근접 3대)으로 다시 생성. 기존 차종 일부의 3번째 이웃이 제네시스로 바뀜 |
| 제원 | 완료 | 2026-10-06 genesis.com 카탈로그(202610) SPECIFICATIONS에서 기본 모델 행: 치수·공차중량·출력·토크·복합연비(GV60은 전비·주행거리·배터리). docs/research/specs_kr_2026-10-06/genesis.csv. GV80 복합연비는 기본 모델 해당 행(빌트인 캠 유무)을 특정할 수 없어 비움, GV60 출력은 kW 표기라 PS 칸 비움(환산 안 함). specs_from_research.py가 폴더명의 날짜(YYYY-MM-DD)를 확인일로 씀 |
- 사람이 할 일: 원격 시드(`pnpm seed -- --allow-remote`) → /admin/catalog에서 제네시스 6종 공개 → 검수 시트에서 사진 확인.

## W. 트랙 G — 차별화 기능 (2026-10-06, 출처: Claude outputs/carlens_differentiation_tasks_2026-10-06.md §1~§4, 공개 출처 화면 G1-5a~G1-5d)
광고 방화벽(D-98) 유지: 이 트랙의 어떤 화면에도 광고·딜러 카드를 넣지 않는다. 결정 필요 4건은 §K 「트랙 G DECISION_NEEDED」.

### G0 — 데이터 전제 (최우선)
| ID | 태스크 | 담당 | 완료 조건 |
|---|---|---|---|
| G0-1 | 권리 확인: 5시리즈(G60)·E클래스(W214) 소스 `/admin/sources/rights` | 사람 | 사용할 소스가 권리 상태 확정(리뷰 게시의 전제) |
| G0-2 | 소스 목록 검수: `reviews.draft.json`·`youtube_comments.draft.json` 초안의 출처·날짜·채널 칸 채우기, 금지어 1건 수정 | 사람 + Cowork | `human_checked` 처리 가능한 행 확정 |
| G0-3 | 오프라인 claim 추출(D-100, Claude Code 세션, 비용 0) G60·W214 | Claude Code | claim 초안 + 소스당 근거 위치(문단·타임스탬프) |
| G0-4 | claim 승인, 한국 트림 매핑 확인, `check_publish_gate` 통과, `/admin/publish`에서 승인·게시 | 사람 | `g60-vs-w214` 등 PUBLISHED 1건 이상, 공개 URL에서 보임 |
| G0-5 | 게시 후 점검: noindex 해제 판정, 허브·비교·리포트 화면 스크린샷 검수 | Cowork | 판정 기록 |

게시 문장은 설계도 §5 기준을 지킨다: 데이터에서 계산된 문장만("리뷰 N편 분석, 합의 축·갈리는 축, 리뷰 차량과 한국 트림 차이"). 쓸 수 없으면 발행하지 않는다.

- G0-3 준비(2026-10-06): 오프라인 추출 3단계 — ① `pnpm export:offline <세대> --allow-remote`(사람 실행, 수집 완료·권리 확정 소스의 문단을 dist/offline/<세대>/에 내보냄, DB는 읽기만) ② Claude Code 세션이 `<source_id>.json`(entity + extraction) 작성 ③ `pnpm import:offline <파일들> --allow-remote`(사람 실행, D-100 검사 통과분만 EXTRACTED). 내보낸 폴더는 가져오기 후 삭제. 2026-10-06 운영 G60 수집 완료 13.
- G0-4 준비(2026-10-06, D-118): 오프라인 Writer 3단계 — ① G60 claim 승인·매핑 후 `pnpm export:writer VEHICLE_HUB <세대> --allow-remote`(사람 실행, DB 읽기만) ② Claude Code 세션이 `<slug>.json`(page_type·generations·writer_output) 작성 ③ `pnpm import:writer dist/offline/writer --allow-remote`(사람 실행, 검사 통과분만 DRAFT). 이후 FACT_CHECK → 승인 → 게시는 /admin/publish에서 사람이 한다. 2026-10-06 운영 G60 G0-3 완료: claim 117건 EXTRACTED(승인 대기).
- G0-4 보조(2026-10-06): Claim Review 목록에 차종별 현황(리뷰·대기·승인·거부·claim 없는 리뷰)과 `?gen=` 필터, 검수 대기가 남은 리뷰 먼저 정렬. 운영에서 W214 리뷰 2건이 EXTRACTED인데 claim 0건 — 원인 확인 필요(오프라인 가져오기는 통과 claim 0건이면 리뷰를 만들지 않음).
- G0-4 보조 2(2026-10-06, D-119, 0029·0030): 매핑 화면 메모 틀·해외 리뷰 기본값 버튼(#108). 목록에서 일괄 확정 — 줄마다 계획(같은 트림·유사 트림·트림 확인 안 됨) 표시, 관계 UNKNOWN 추가(국내 트림 없음, 트림 의존 항목 일부), v_trim_deltas가 UNKNOWN 행을 국내 트림 없이 보여 줌. Writer 프롬프트 1.1.0(UNKNOWN 표기 규칙). 운영 반영은 0029·0030 push 승인 후.
- 병렬 세션 운영(2026-10-06 장애 후 정리): 로컬 Supabase의 start·stop은 메인 세션만 한다. 사이드 세션은 각자 worktree에서 작업하고 같은 폴더에서 브랜치를 바꾸지 않는다. E2E는 한 번에 한 세션만 돌린다(포트 3000). 재부팅 뒤 Windows가 54322를 다른 프로그램의 임시 포트로 잡으면 `supabase start`가 ECONNREFUSED로 실패한다. 그때는 그 연결이 끝난 뒤 다시 시작한다. 재부팅 뒤 PowerShell 기본 Node가 20이면 원격 스크립트가 실패하므로 Node 24 경로를 먼저 지정한다.

### G1 — 구경에서 차별점으로 이어지는 통로 (G0-4 이후 켜기, 코드는 선행 가능)
| ID | 태스크 | 담당 | 완료 조건 |
|---|---|---|---|
| G1-1 | 구경 카드·허브에 "비교에 담기": Garage에 2~3대 담고 `/compare`로 이동. 리뷰 축이 없는 차종은 공식 가격·제원·사진 비교만, 리뷰 축은 "준비 중" | Claude Code / Lovable | 담기→비교 이동 동작, 총액·점수 없음, 모바일 확인 |
| G1-2 | 구경 첫 화면 후킹 줄: 게시된 합의가 있을 때만 "분석한 리뷰의 합의·갈림 한 줄"(데이터에서 생성) | Claude Code | 게시 0건이면 미표시, 있으면 리포트 링크 |
| G1-3 | 허브 "한국 사양 차이" 블록: 게시된 trim_mappings만 | Claude Code | 리뷰 차량·한국 트림·차이 표시, 출처 링크 |
| G1-4 | 허브 "구매자 체크리스트" 연결: 게시 claim에서 만든 시승 확인 항목 | Claude Code | 항목마다 근거 claim 링크 |
| G1-5a | 공개용 뷰 v_public_sources: 권리 확정(LINK_ONLY·LICENSED) + 링크 생존 통과 소스만, 매체명·제목·국가·날짜·원문 링크·관련 차종만 표시 | Claude Code | RESTRICTED·NEW·링크 끊김 소스가 뷰에 나오지 않는 pgTAP 테스트 통과, 확인자 이름 컬럼 없음 |
| G1-5b | 차종 리포트·허브 하단 「이 분석에 쓴 출처」 블록 | Claude Code | 출처 0건이면 블록 미표시, 광고 없음 |
| G1-5c | 상단 「참고한 출처」 전체 목록 페이지(차종·국가 필터, 안내 문구, 문의 이메일 표시) | Claude Code / Lovable | 모바일 확인, 폼·연락처 수집 없음, 외부 링크 rel="noopener noreferrer" |
| G1-5d | 게시 전 점검: RESTRICTED 소스 비노출, RESTRICTED로 바꾼 직후 화면에서 사라지는지(재검증 시간 포함) | 사람 + Cowork | 점검 기록 |

G1-5a~G1-5d 선행: G0-1 권리 확정. 값은 00 D-117 PUBLIC_SOURCE_LIST.
- G1-5a 진행(2026-10-06, 0028): v_public_sources(매체·제목·국가·날짜·원문 링크·관련 차종만) — 권리 LINK_ONLY·LICENSED 확정(NEW·ARCHIVED 제외) + 주 1회 검사를 한 번 이상 받았고 최신 결과가 FAILED가 아닌 소스. UNVERIFIED(자동 점검 거절)는 통과로 봄(D-112 배지와 같은 해석). 주 1회 출처 검사가 리뷰 소스(REVIEW_SOURCE)도 확인. pgTAP 210(9개). 원격 반영 완료(2026-10-06, 사용자 승인 후 db push). 화면(G1-5b·c)은 게시 데이터가 생긴 뒤.
- G1-5b 진행(2026-10-06): 차종 허브(게시된 분석 바로 아래, 광고 칸보다 위)와 차량 리포트(09) 하단에 「이 분석에 쓴 출처」. v_public_sources와 v_claim_public 원문 링크의 교집합만 보여 주고(마이그레이션 없음), 0건이면 블록이 없으며 /sources?car=<세대> 링크를 단다. 첫 G60 게시 후 운영 화면 확인 필요.
- G1-5c 완료(2026-10-06, #100·#104, 마이그레이션 없음): `/sources` 「참고한 출처」 — v_public_sources만 읽고 차종·국가 필터(GET), 매체명·제목·국가·날짜·원문 링크(rel="noopener noreferrer")·관련 차종을 최신순으로 표시. 안내 문구는 D-99(「법률 확인 완료·문제없음」 계열 표현 없음), 수정·삭제 요청은 carlens.partners@gmail.com 주소 표시(입력란·연락처 수집 없음), 광고·점수·순위 없음. 게시된 콘텐츠(v_published_contents)가 0건이면 404이고 sitemap에는 넣지 않음. 머리글(640px 이상)·바닥글(전 폭)에 링크 연결 — 같은 조건(게시 1건 이상)일 때만 표시, 375px는 머리글에 자리가 없어 바닥글만. 검증: pnpm test 195 통과, public-sources E2E 6/6(375px 모바일 포함), 정직성 가드 통과. 한계: 게시 0건일 때의 404는 공유 DB에 게시 콘텐츠가 있어 E2E로 직접 내리지 못하고 판정 함수를 스텁으로 검증, 링크 표시는 화면 재생성 주기(최대 1시간)만큼 늦게 바뀔 수 있음. 주의: PR #104 제목의 `g1-5d`는 브랜치 이름일 뿐이며, 이 표의 G1-5d(게시 전 점검, 사람+Cowork)는 아직 하지 않았다. s13-browse E2E는 Docker·DB 재시작과 겹쳐 간헐 실패했으나 스택 안정 후 11/11 통과(코드 문제 아님).

### G2 — 시간 축 (지금부터 쌓지 않으면 복원 불가)
| ID | 태스크 | 담당 | 완료 조건 |
|---|---|---|---|
| G2-1 | 공식 가격 이력 기록: 가격 확인·변경 시 이전 값을 유효기간과 함께 보존(덮어쓰지 않음), 변경 감지는 주 1회 출처 검사와 연동 | Claude Code | 가격이 바뀐 모의 데이터로 이력 2행 이상 생성 테스트 통과 |
| G2-2 | 허브 "공식 가격 변경 이력" 표(출처·확인일 포함). 「예측·추천」 문구 없음 | Claude Code / Lovable | 이력이 1건뿐이면 "변경 이력 없음 · 확인일" 표시 |
| G2-3 | 컨센서스 시점 스냅샷 비교(출시 직후 vs 이후) | Claude Code | 리뷰가 시점별로 쌓인 뒤에만. 지금은 스냅샷 저장만 확인 |

프로모션 이력은 공식 공지 출처가 있을 때만 별도 결정 후 다룬다(표기·법령 오해 방지, §5 결정 항목).

- G2-1 진행(2026-10-06, 0026): 가격 이력 규칙을 DB로 옮김 — (trim, valid_from) 1행, 새 행이 들어오면 이전 행을 전날로 닫음, 과거 행 보충 시 종료일 자동, 저장된 가격·기준일·VAT 상태는 수정 불가(바뀌면 새 행). 그동안 시드는 새 가격 행을 넣어도 이전 행을 닫지 않아 "현재 가격"이 둘이 될 수 있었음(관리 화면 경로만 닫았음). 주 1회 출처 검사(D-112)는 가격·제원 페이지의 ETag·Last-Modified·크기를 기록하고, 이전 정상 검사와 다르면 CHANGED로 사람에게 알림(페이지 내용은 읽지 않음). 테스트: pgTAP 190(9개), DB 테스트(시드로 가격 변경 → 이력 2행·이전 행 9/30 종료·현재 가격 1개). 2026-10-06 첫 원격 비교에서 CHANGED 42건이 모두 매번 새로 만드는 페이지(BMW 구성기 제원 38·포르쉐 모델 4)의 잘못된 신호로 확인 → CHANGED는 공식 가격(PRICE) 페이지만, ETag·Last-Modified만 비교하고, 그런 사이트(configure.bmw.co.kr·www.porsche.com)는 "감지 불가" 개수로만 표시. 원격 반영 완료(2026-10-06, 사용자 승인 후 db push).

- G2-2 진행(2026-10-06, 0027): 공개 뷰 v_price_history(공개 차종·확인된 국내 트림의 가격 기간 전부, 출처·확인일) + 차종 허브 "공식 가격 변경 이력" 섹션. 가격이 바뀐 트림만 기간별로 표시(닫힌 기간·현재), 바뀐 적이 없으면 "변경 이력 없음 · 확인 날짜". 「예측·추천」 문구 없음. 테스트: pgTAP 200(4개), E2E price-history. 원격 반영 완료(2026-10-06, 사용자 승인 후 db push).

### G3 — 재방문 장치 (연락처 수집 없이)
| ID | 태스크 | 담당 | 완료 조건 |
|---|---|---|---|
| G3-1 | "마지막 방문 이후 Garage 차종의 공식 가격·출처 변경" 표시: 브라우저 저장소만 사용(try/catch), 서버 저장 없음 | Claude Code / Lovable | 저장소 차단 시에도 화면 정상, 변경 없음이면 미표시 |
| G3-2 | 이벤트 확인 화면: 비교 시작·가중치 조작·출처 클릭·외부 클릭을 관리자 Analytics에서 확인 | Claude Code | 이벤트 이름과 집계만, 목표 숫자 없음 |
- G3-2 완료(2026-10-06): /admin/growth "이벤트 집계" — D-89 이벤트 13개의 건수·세션 수(선택 기간), 출처 클릭·외부 클릭은 종류별(payload.kind). 목표 숫자 없음. 같은 계산이 터미널 리포트(computeGrowth)에도 들어감. E2E growth-admin 보강.
- G3-1 진행(2026-10-06): /garage에 "마지막 방문 이후 바뀐 공식 정보" — 저장한 차의 가장 낮은·가장 높은 공식 가격, 공식 가격이 있는 트림 수, 가격 재확인 날짜를 이 브라우저의 localStorage(cl_garage_snapshot_v1)에 남긴 지난 방문 값과 비교. 서버 저장·연락처 없음, 저장소 차단 시 미표시, 첫 방문·변경 없음이면 미표시. 사실만 표시(인상·하락 판단이나 「추천」 없음). 테스트: 단위 4, E2E garage-changes 2.
- 소비자 화면 Lovable 이벤트 예외 완료(2026-10-07, D-120·D-121): 「차구경」 명칭 결정, chagugyeong.lovable.app 한 곳에서 POST /api/v1/events 교차 출처 허용(본문 session_id, 쿠키 없음, channel_ref=lovable). 마이그레이션·새 이벤트 이름·화면 변경 없음. 운영 배포 전.

- 제원 보충(2026-10-07, #110, 마이그레이션 없음): EQS 450 SUV·렉서스 ES 5개·볼보 3개 추가로 trim_specs_kr 211→220. 벤츠 E200~E300·EQB·EQE·EQE SUV·마이바흐 SL, 렉서스 350h, 랜드로버 31개는 공식 자료 미확인(빈칸). E 350 e 본문 문구·ES 350e 전비(km/kW 표기)는 보류. 운영 반영 없음.

- 폴스타·MINI 추가(2026-10-07, D-122, 마이그레이션 없음): TIER_B 10개 세대(폴스타 2·3·4, MINI 쿠퍼·5도어·컨버터블·컨트리맨·일렉트릭 쿠퍼·에이스맨·컨트리맨) · 국내 트림 32(가격 32: MINI 24 VAT 포함 명시, 폴스타 8 VAT 표기 없음) · 새 차급 2(소형 프리미엄 해치백·컨버터블, 권장안) · 제원 28 · Commons 사진 후보 19(human_checked 아님, 번호판 영역 미지정). 권장안(차급 2·폴스타 2 포함·JCW 가격 표시 트림만·SE/GB)과 시승 링크 2개 사용자 승인 후 반영, listed_at 안 건드림, 운영 반영 없음. 다음 차(D-84) 규칙 재생성으로 기존 차종 14대의 이웃이 바뀜(볼보 XC40은 3대 모두 MINI) → 2026-10-07 사용자 검토 후 그대로 유지. MINI 쿠퍼 컨버터블은 차급에 혼자라 MINI 쿠퍼(3도어)와 편집 고정 짝(컨버터블→쿠퍼 rank 10, 쿠퍼→컨버터블 rank 30, 사용자 승인). 근거 docs/research/catalog_kr_2026-10.md 「Polestar · MINI」.
