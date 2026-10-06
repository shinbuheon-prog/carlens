# 02_DATA_MODEL — 도메인 모델·스키마·상태 머신

원칙: `vehicle`, `generation`, `trim`, `market`을 절대 섞지 않는다. 가격은 차량에 붙는 단일 값이 아니라 트림별 유효기간 이력이다. claim은 반드시 "어떤 트림을 타고 한 말인지"를 가진다. 상태는 모두 enum이며 text로 저장하지 않는다.

## 1. 도메인 관계

```
brands
  └─ vehicles (model)
      └─ generations                ← 리뷰·consensus의 기준 단위
          ├─ trims (market별) ── trim_price_history
          ├─ reviews
          │   └─ claims
          │       ├─ claim_evidence
          │       └─ claim_verifications
          └─ consensus_snapshots

trims(review market) ── trim_mappings ── trims(KR)
                            └─ trim_mapping_dimensions (축별 applicability)

contents ── content_claims ── claims
   ├─ assets
   ├─ publications
   └─ analytics_events

users ── approvals
workflow_runs (모든 에이전트 호출·상태 전이 감사 로그)
state_transitions (허용 전이표, 시드)
```

## 2. Enum

```sql
create type claim_dimension as enum (
  'RIDE','HANDLING','NVH','POWERTRAIN','EFFICIENCY',
  'INTERIOR_QUALITY','INFOTAINMENT','SECOND_ROW','CARGO','VALUE',
  'AS_NETWORK','RESIDUAL','PROMOTION_VOLATILITY','KR_OPTION_FIT');
create type claim_polarity as enum ('POS','NEU','NEG');
create type claim_type as enum ('FACT','OPINION','COMPARISON');
create type claim_status as enum ('EXTRACTED','APPROVED','REJECTED');
create type rights_status as enum ('UNKNOWN','LINK_ONLY','LICENSED','OWN','RESTRICTED');
create type ingestion_method as enum ('ARTICLE','MANUAL_NOTE','MANUAL_TEXT');
create type source_type as enum ('ARTICLE','VIDEO','OFFICIAL','NEWS','RECALL');
create type source_status as enum ('NEW','RIGHTS_CHECK','INGESTED','EXTRACTED','ARCHIVED');
create type review_status as enum ('EXTRACTED','MATCHED','NEEDS_HUMAN','MAPPED');
create type trim_equivalence as enum ('SAME','CLOSE','DIFFERENT_POWERTRAIN','NOT_SOLD','UNKNOWN'); -- UNKNOWN: 00 D-119, 0029
create type dimension_applicability as enum ('APPLICABLE','PARTIAL','NOT_APPLICABLE');
create type verification_result as enum ('VERIFIED','CONFLICT','UNVERIFIABLE');
create type verification_method as enum ('OEM_DOC','OFFICIAL_SPEC','HUMAN');
create type consensus_scope as enum ('GLOBAL','KR_APPLICABLE');
create type content_status as enum (
  'IDEA','INGESTED','DRAFT','FACT_CHECK','RIGHTS_CHECK','REVIEW_REQUIRED',
  'APPROVED','SCHEDULED','PUBLISHED','UPDATE_REQUIRED','ARCHIVED');
create type page_type as enum ('VEHICLE_HUB','GLOBAL_REVIEWS','COMPARE');
create type app_role as enum ('ADMIN','EDITOR','SERVICE_AGENT');
create type actor_type as enum ('HUMAN','SERVICE_AGENT','SYSTEM');
create type approval_decision as enum ('APPROVE','REJECT');
create type event_name as enum ('VIEW','WEIGHT_CHANGE','CLAIM_CLICK','SOURCE_CLICK','OUTBOUND_CLICK',
  'DISCOVER_VIEW','CARD_IMPRESSION','VEHICLE_OPEN','SAVE','UNSAVE','NEXT_CAR_CLICK','GARAGE_VIEW','GARAGE_COMPARE_START');  -- Phase 2 값은 0018
create type publication_channel as enum ('WEB');   -- V1. NAVER/YOUTUBE는 P1에 추가
```

`packages/schemas`의 Zod enum은 위와 1:1이어야 하며, 테스트가 이를 검증한다.

## 3. 테이블

### 3.1 차량·시장 마스터

| 테이블 | 필드 | 제약·인덱스 |
|---|---|---|
| `brands` | id uuid PK, name text NN, name_ko text, country_code char(2), slug text NN, created_at | UNIQUE(slug) |
| `segments` | id uuid PK, code text NN, name_ko text NN, body_type text, default_weights jsonb | UNIQUE(code) |
| `vehicles` | id uuid PK, brand_id FK, segment_id FK, model_name text NN, model_name_ko text, slug text NN, status text NN default 'ACTIVE', timestamps | UNIQUE(brand_id, slug) |
| `generations` | id uuid PK, vehicle_id FK, code text NN, slug text NN, start_year smallint, end_year smallint, global_launch_date date, kr_launch_date date, facelift_of uuid FK generations, status text NN, timestamps | UNIQUE(vehicle_id, code), UNIQUE(slug) |
| `markets` | code char(2) PK, name_ko text, locale text, currency_code char(3) | 시드: KR, US, UK, DE |
| `trims` | id uuid PK, generation_id FK, market_code FK markets, name text NN, powertrain jsonb, drivetrain text, specs jsonb, official_source_id FK sources NULL, verified_at timestamptz, verified_by FK users, active bool default true, timestamps | UNIQUE(generation_id, market_code, name); (generation_id, market_code) |
| `trim_price_history` | id uuid PK, trim_id FK, price numeric(14,2) NN, currency char(3) NN, valid_from date NN, valid_to date, source_id FK sources, verified_at timestamptz, vat_status text NN default 'INCLUDED_STATED' (INCLUDED_STATED·NOT_STATED, D-90, 0020), created_at | CHECK(valid_to IS NULL OR valid_to >= valid_from); (trim_id, valid_from DESC) |
| `trim_mappings` | id uuid PK, review_trim_id FK trims, kr_trim_id FK trims, equivalence trim_equivalence NN, delta_notes text, confidence numeric(4,3) CHECK 0..1, status text NN default 'PROPOSED', reviewed_by FK users, reviewed_at, created_at | UNIQUE(review_trim_id, kr_trim_id) WHERE status='CONFIRMED'; KR 리뷰는 review_trim_id = kr_trim_id, SAME 자동 생성 |
| `trim_mapping_dimensions` | mapping_id FK, dimension claim_dimension, applicability dimension_applicability NN, reason text | PK(mapping_id, dimension). CONFIRMED mapping은 14행 모두 존재 |

### 3.2 소스·리뷰·Claim 그래프

| 테이블 | 필드 | 제약·인덱스 |
|---|---|---|
| `reviewers` | id uuid PK, display_name text NN, publisher text, country_code char(2), channel_url text, reviewer_type text, stats jsonb, timestamps | (publisher, country_code) |
| `sources` | id uuid PK, source_type NN, canonical_url text NN, url_hash text NN, publisher text, reviewer_id FK, country_code char(2), language text, title text, published_at timestamptz, rights_status NN default 'UNKNOWN', ingestion_method NN, fetch_error text, raw_ref text (Storage path), raw_content_hash text, status source_status NN default 'NEW', metadata jsonb, timestamps | UNIQUE(url_hash); (status, rights_status) |
| `source_snapshots` | id uuid PK, source_id FK, captured_at NN, content_hash text, storage_ref text, parser_version text, retention_until timestamptz NN, metadata jsonb | (source_id, captured_at DESC). retention 90일 |
| `reviews` | id uuid PK, source_id FK, generation_id FK, reviewed_trim_id FK trims NULL, market_code char(2), summary text, test_conditions jsonb, status review_status NN default 'EXTRACTED', extracted_at | (generation_id, status); (source_id) |
| `claims` | id uuid PK, review_id FK NN, dimension claim_dimension NN, polarity claim_polarity, intensity smallint CHECK 1..3, claim_type NN, paraphrase_ko text NN, original_excerpt text CHECK length ≤ 200, trim_dependent bool NN default false, confidence numeric(4,3) CHECK 0..1, status claim_status NN default 'EXTRACTED', rejected_reason text, agent_run_id FK workflow_runs, reviewed_by FK users, timestamps | (review_id, status); (dimension, status). polarity는 OPINION/COMPARISON에 NN(트리거) |
| `claim_evidence` | id uuid PK, claim_id FK NN, source_id FK NN, locator_type text NN ('PARAGRAPH','TIMESTAMP','QUOTE_HASH','PAGE'), locator_value text NN, evidence_url text, source_revision_hash text, excerpt text CHECK ≤ 200, evidence_hash text, created_at | UNIQUE(claim_id, source_id, locator_type, locator_value) |
| `claim_verifications` | id uuid PK, claim_id FK, method verification_method NN, result verification_result NN, evidence_source_id FK sources, verified_by FK users, note text, verified_at NN | (claim_id, verified_at DESC) |
| `consensus_snapshots` | id uuid PK, generation_id FK, dimension NN, scope consensus_scope NN, as_of timestamptz NN, review_count int NN, pos int NN, neu int NN, neg int NN, disagreement_index numeric(5,4), algorithm_version text NN, trim_split jsonb, source_ids uuid[], is_latest bool NN default false | UNIQUE(generation_id, dimension, scope, as_of, algorithm_version); partial UNIQUE(generation_id, dimension, scope) WHERE is_latest |

### 3.3 콘텐츠·승인·행동

| 테이블 | 필드 | 제약·인덱스 |
|---|---|---|
| `contents` | id uuid PK, page_type NN, generation_ids uuid[] NN (hub/global 1개, compare 2개), slug text NN, canonical_path text NN, locale text default 'ko-KR', title text, body jsonb NN, status content_status NN default 'IDEA', version int NN default 1, content_hash text, preview_token text, generated_by_run FK workflow_runs, reviewed_by FK users, published_at, stale_reason text, timestamps | UNIQUE(canonical_path); (status) |
| `content_claims` | content_id FK, claim_id FK, section_key text, ordinal int | PK(content_id, claim_id, section_key) |
| `assets` | id uuid PK, content_id FK, asset_type text, storage_path text, template_version text, rights_status NN CHECK = 'OWN', render_params jsonb, timestamps | V1 공개 자산 OWN만 |
| `publications` | id uuid PK, content_id FK, channel publication_channel NN, external_id text, channel_url text, status text NN, scheduled_at, published_at, utm jsonb, approved_by FK users, attempt_count int default 0, last_error text, idempotency_key text | UNIQUE(idempotency_key) |
| `users` | id uuid PK (= auth.users.id), display_name text, app_role app_role NN, active bool default true, timestamps | |
| `approvals` | id uuid PK, entity_type text NN, entity_id uuid NN, stage text NN, decision approval_decision NN, actor_user_id FK users NN, entity_version int NN, entity_hash text NN, note text, created_at | (entity_type, entity_id, stage, created_at DESC) |
| `workflow_runs` | id uuid PK, job_type text NN, entity_type text, entity_id uuid, from_state text, to_state text, actor_type actor_type NN, actor_user_id FK users, model_provider text, model_id text, prompt_version text, input_hash text, input_tokens int, output_tokens int, latency_ms int, cost_usd numeric(10,4), status text NN, started_at NN, ended_at, metrics jsonb, error text | (entity_type, entity_id, started_at); (status) |
| `state_transitions` | entity_type text, from_state text, to_state text, allowed_actor actor_type | PK(entity_type, from_state, to_state, allowed_actor). 시드 데이터 |
| `analytics_events` | id bigint PK, session_id uuid NN, content_id FK NULL, event_name event_name NN, dimension claim_dimension NULL, payload jsonb, channel_ref text, occurred_at timestamptz NN | (session_id, occurred_at); (event_name, occurred_at); (content_id, event_name) |

`monetization_links`는 V1 마이그레이션에 포함하지 않는다(P1).

### 3.4 Phase 2 — 카탈로그·Discovery (00 D-80~D-86)

| 테이블 | 핵심 컬럼 | 규칙 |
|---|---|---|
| `vehicles.tier` (추가 컬럼) | text CHECK IN ('TIER_A','TIER_B') DEFAULT 'TIER_B' | TIER_B 차종에는 consensus·콘텐츠를 만들지 않는다 |
| `vehicle_images` | id, generation_id FK, trim_id FK NULL, storage_path 또는 image_url, source_page_url NN, license NN, license_url, author, changes, retrieved_at NN, human_checked bool NN DEFAULT false, checked_by FK users NULL, checked_at | 공개 뷰는 human_checked=true만. 출처는 00 D-83(Commons 명시 라이선스, 확인된 제조사 보도사진)만. 기존 `assets`(OWN 전용)와 분리 |
| `discovery_edges` | id, from_generation_id FK, to_generation_id FK, edge_type text CHECK IN ('SAME_SEGMENT','PRICE_NEIGHBOR','ASPIRATIONAL','ALTERNATIVE'), rank int, active bool, created_by FK users | UNIQUE(from, to, edge_type). 운영자가 정한 순서만(LLM 금지, D-84) |
| `garage_items` | id, visitor_key_hash text NN, generation_id FK, source_surface text, created_at, deleted_at | visitor_key_hash = HMAC(cl_sid). partial UNIQUE(visitor_key_hash, generation_id) WHERE deleted_at IS NULL. anon·authenticated 직접 접근 금지, 서버 Route Handler만(D-85) |
| `event_name` enum 추가 | DISCOVER_VIEW, CARD_IMPRESSION, VEHICLE_OPEN, SAVE, UNSAVE, NEXT_CAR_CLICK, GARAGE_VIEW, GARAGE_COMPARE_START | 개인정보 없음(D-18 규칙 그대로) |

Phase 2 공개 뷰: `v_discover_cards`(차종 카드: 이름·세대·시작 가격·사진 1장·티어·TIER_A면 합의 요약), `v_vehicle_images`(human_checked만), `v_discovery_next`(active edge). anon은 이 뷰들만 읽는다.

## 4. 뷰

| 뷰 | 정의 | 용도 |
|---|---|---|
| `review_dimension_votes` | review × dimension별 APPROVED claim의 polarity 다수결(동률 NEU). 컬럼: review_id, generation_id, dimension, polarity, applicability(해당 review의 CONFIRMED mapping → trim_mapping_dimensions.applicability, 매핑 없으면 NULL), claim_ids uuid[] | consensus 입력 |
| `v_vehicle_hub` | 공개용: generation, KR trims(active) + 최신 가격(valid_to IS NULL), verified_at, latest consensus 요약, 경쟁 generation slug | 공개 허브 |
| `v_consensus_latest` | is_latest snapshot + 등급(DISAGREEMENT_GRADES) + 데이터 부족 플래그(review_count < MIN_REVIEWS_FOR_DISPLAY) | 공개 global-reviews |
| `v_compare` | 두 generation의 v_consensus_latest를 dimension 기준 join | 공개 compare |
| `v_claim_public` | APPROVED claim + evidence locator + source(publisher, country, published_at, canonical_url) + reviewed_trim name. original_excerpt·excerpt 제외 | evidence drawer |

anon 역할은 `v_*` 뷰에만 SELECT 권한을 가진다. 뷰는 PUBLISHED 상태의 contents에 연결된 generation만 노출한다.

## 5. 함수

### `transition(entity_type, entity_id, to_state, actor actor_type, actor_user_id uuid, note text)`
1. 현재 상태를 읽는다.
2. `state_transitions`에 (entity_type, from, to, actor) 행이 없으면 `TRANSITION_NOT_ALLOWED`.
3. to_state = 'APPROVED'이면 actor = 'HUMAN'이어야 하고, `approvals`에 (entity, stage='REVIEW_REQUIRED', decision='APPROVE', entity_hash = 현재 해시) 행이 있어야 한다. 없으면 `VALID_APPROVAL_NOT_FOUND`.
4. to_state = 'PUBLISHED'이면 `check_publish_gate(entity_id)`가 true여야 한다. 아니면 `PUBLISH_GATE_FAILED`.
5. 상태를 갱신하고 `workflow_runs`에 전이 로그를 쓴다.

### `content_hash(content_id)` → text
`sha256(canonical jsonb(body) || sorted content_claims(claim_id, section_key, ordinal) || version)`. 승인 시 approvals.entity_hash에 저장하고, 전이 시 재계산해 비교한다.

### `check_publish_gate(content_id)` → boolean (+ `publish_gate_report(content_id)` → jsonb로 실패 사유)
모두 만족해야 true:
- content_claims의 모든 claim이 status APPROVED
- 각 claim에 claim_evidence ≥ 1, 그 source가 존재하고 rights_status ≠ RESTRICTED, UNKNOWN도 불가
- 각 generation의 모든 review가 MAPPED
- 독립 source 수 ≥ MIN_INDEPENDENT_SOURCES, 국가 수 ≥ MIN_COUNTRIES
- FACT claim 중 VERIFIED 비율 ≥ MIN_FACT_VERIFIED_RATIO
- SAME 아닌 매핑의 claim을 쓰면 body에 `kr_delta` 섹션 존재
- content_hash가 승인 해시와 일치
- 공개 KR trim의 verified_at이 STALE_FACT_DAYS(60) 이내

임계값은 `config/publish-gates.ts`와 동일 값을 `app_config` 테이블(key/value)에서 읽는다. 두 곳 값 일치는 테스트로 확인한다.

### `recompute_votes()`
materialized 아님. `review_dimension_votes`는 일반 뷰. 이 함수는 불필요하면 만들지 않는다.

## 6. 상태 머신과 허용 전이표 (`state_transitions` 시드)

### Source
`NEW → RIGHTS_CHECK (HUMAN|SYSTEM) → INGESTED (SYSTEM|SERVICE_AGENT) → EXTRACTED (SERVICE_AGENT) → ARCHIVED (HUMAN)`
RIGHTS_CHECK에서 RESTRICTED 판정 시 → ARCHIVED (HUMAN).

### Review
`EXTRACTED → MATCHED (SERVICE_AGENT) | NEEDS_HUMAN (SERVICE_AGENT|SYSTEM)`, `MATCHED → MAPPED (HUMAN)`, `NEEDS_HUMAN → MAPPED (HUMAN)`.
MAPPED는 HUMAN만.

### Claim
`EXTRACTED → APPROVED (HUMAN)`, `EXTRACTED → REJECTED (HUMAN)`, `APPROVED → REJECTED (HUMAN)`.

### Content
```
IDEA → INGESTED (SYSTEM)
INGESTED → DRAFT (SERVICE_AGENT|HUMAN)
DRAFT → FACT_CHECK (SYSTEM)
FACT_CHECK → RIGHTS_CHECK (HUMAN)        FACT_CHECK → DRAFT (HUMAN)
RIGHTS_CHECK → REVIEW_REQUIRED (HUMAN)   RIGHTS_CHECK → DRAFT (HUMAN)
REVIEW_REQUIRED → APPROVED (HUMAN)       REVIEW_REQUIRED → DRAFT (HUMAN)
APPROVED → SCHEDULED (HUMAN|SYSTEM)
SCHEDULED → PUBLISHED (SYSTEM)           -- check_publish_gate 통과 시
PUBLISHED → UPDATE_REQUIRED (SYSTEM|HUMAN)
UPDATE_REQUIRED → DRAFT (HUMAN|SYSTEM)
PUBLISHED → ARCHIVED (HUMAN)
UPDATE_REQUIRED → ARCHIVED (HUMAN)
```
어떤 상태도 건너뛰지 않는다. APPROVED로 들어오는 행은 actor HUMAN 하나뿐이다.

## 7. RLS 원칙

| 역할 | 권한 |
|---|---|
| anon | `v_*` 뷰 SELECT만. 테이블 직접 접근 불가 |
| authenticated + app_role EDITOR | sources, reviews, claims, claim_evidence, trims, trim_price_history, trim_mappings(+dimensions), contents, content_claims: SELECT/INSERT/UPDATE. approvals INSERT 불가 |
| authenticated + app_role ADMIN | 전체 + approvals INSERT + users 관리 |
| service_role (서버 전용) | 전체. 단 상태 변경은 `transition()`만 호출(코드 규약 + 테스트) |

`analytics_events` INSERT는 서버 Route Handler가 service role로 수행한다(anon 직접 INSERT 금지).

## 8. 시드 파일 형식 (`supabase/seed/`)

| 파일 | 컬럼 |
|---|---|
| `brands.csv` | slug, name, name_ko, country_code |
| `vehicles.csv` | brand_slug, slug, model_name, model_name_ko, segment_code |
| `generations.csv` | vehicle_slug, code, slug, start_year, end_year, global_launch_date, kr_launch_date |
| `trims_kr.csv` | generation_slug, market_code(KR), trim_name, powertrain_json, drivetrain, price, currency, valid_from, official_source_url, verified_at |
| `trims_review_markets.csv` | generation_slug, market_code, trim_name, powertrain_json, drivetrain |
| `sources.csv` | canonical_url, source_type, publisher, reviewer_name, country_code, language, title, published_at, ingestion_method, rights_status |
| `state_transitions.csv` | entity_type, from_state, to_state, allowed_actor |
| `app_config.csv` | key, value |

실제 차량 값(가격·사양)은 사람이 공식 자료에서 입력한다. Claude Code는 시드 값을 만들지 않는다.
