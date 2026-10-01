# 03_API_AND_AGENTS — API 계약과 에이전트 규약

## 1. API 원칙
- 공개 GET은 `v_*` 뷰만 읽는다. 관리 테이블에 직접 접근하지 않는다.
- 관리자 API는 Supabase JWT + `users.app_role` 검증. 에이전트 작업은 서버 내부 호출(Route Handler → `src/lib/agents`)이며 외부 노출 없음.
- `SUPABASE_SERVICE_ROLE_KEY`는 `src/lib/db/server.ts`에서만 import한다. lint 규칙으로 다른 경로 import를 금지한다.
- 상태를 바꾸는 POST는 `Idempotency-Key` 헤더를 받고 `publications.idempotency_key`로 중복을 막는다.
- 모든 상태 변경은 DB 함수 `transition()`을 통해서만 일어난다.
- 에러 형식: `{ error: { code: string, message: string, details?: unknown } }`. 코드는 `DECISIONS`·DB 예외명과 동일 문자열을 쓴다(`HUMAN_APPROVAL_REQUIRED`, `VALID_APPROVAL_NOT_FOUND`, `PUBLISH_GATE_FAILED`, `TRANSITION_NOT_ALLOWED`, `VALIDATION_FAILED`, `RATE_LIMITED`, `NOT_FOUND`, `FORBIDDEN`).

## 2. 엔드포인트 (V1)

| Method | Endpoint | 용도 | 인증 | 비고 |
|---|---|---|---|---|
| GET | `/api/v1/vehicles/{brand}/{model}` | 허브 데이터 (`v_vehicle_hub`) | Public | ISR 캐시 |
| GET | `/api/v1/generations/{slug}/consensus` | 최신 GLOBAL/KR_APPLICABLE consensus (`v_consensus_latest`) | Public | |
| GET | `/api/v1/compare?generations=a,b` | 동일 축 비교 (`v_compare`) | Public | a,b는 사전순으로 정규화 |
| GET | `/api/v1/claims/{id}/evidence` | 공개 가능한 근거·출처 (`v_claim_public`) | Public | 원문 미포함 |
| POST | `/api/v1/events` | 행동 이벤트 | 익명 세션 쿠키, rate limit | 서버가 service role로 INSERT |
| POST | `/api/v1/admin/sources` | source 등록 | EDITOR+ | url_hash 중복 시 409 |
| POST | `/api/v1/admin/sources/{id}/ingest` | ARTICLE fetch 또는 MANUAL 텍스트 저장 → review 생성 | EDITOR+ | 실패 시 fetch_error 기록, 200 + `{ fallback: 'MANUAL_TEXT' }` |
| POST | `/api/v1/admin/sources/{id}/extract` | Entity Parser + Extractor 실행 | EDITOR+ | 호출 상한 적용 |
| PATCH | `/api/v1/admin/claims/{id}` | claim 수정 | EDITOR+ | 수정 전후를 workflow_runs에 기록 |
| POST | `/api/v1/admin/claims/{id}/transition` | APPROVED / REJECTED | EDITOR+ (HUMAN) | |
| POST | `/api/v1/admin/claims/{id}/verify` | FACT 검증 결과 | EDITOR+ | |
| POST | `/api/v1/admin/trims` / PATCH `/api/v1/admin/trims/{id}` | KR 트림·가격 이력·verified_at | EDITOR+ | |
| POST | `/api/v1/admin/mappings` | 트림 매핑 확정 + 14축 applicability | EDITOR+ (HUMAN) | review → MAPPED 전이 포함 |
| POST | `/api/v1/admin/consensus/recompute?generation=` | votes → snapshot 재계산, is_latest 갱신 | ADMIN | |
| POST | `/api/v1/admin/contents` | Writer 실행 → DRAFT 생성 | EDITOR+ | citation 검증 실패 시 422 |
| POST | `/api/v1/admin/contents/{id}/transition` | 상태 전환 | 상태별 role | APPROVED는 approvals 선행 필요 |
| POST | `/api/v1/admin/approvals` | 사람 승인 기록(entity_hash 포함) | ADMIN (HUMAN) | |
| POST | `/api/v1/admin/publications` | WEB 게시 (SCHEDULED→PUBLISHED, ISR revalidate) | ADMIN | Idempotency-Key 필수 |
| GET | `/api/v1/admin/publish-gate/{content_id}` | `publish_gate_report` | EDITOR+ | 승인 버튼 활성/비활성 근거 |

## 3. 응답 예시

### GET /api/v1/compare?generations=g60,w214
```json
{
  "generated_at": "2026-10-01T09:00:00+09:00",
  "generations": [
    {"slug": "g60", "vehicle": "BMW 5 Series", "code": "G60"},
    {"slug": "w214", "vehicle": "Mercedes-Benz E-Class", "code": "W214"}
  ],
  "dimensions": [
    {
      "code": "RIDE",
      "results": [
        {"generation": "g60", "scope": "KR_APPLICABLE", "review_count": 8, "pos": 6, "neu": 1, "neg": 1,
         "disagreement_index": 0.61, "grade": "SOME_DISAGREEMENT", "insufficient": false,
         "latest_verified_at": "2026-09-30T12:00:00Z"},
        {"generation": "w214", "scope": "KR_APPLICABLE", "review_count": 7, "pos": 5, "neu": 1, "neg": 1,
         "disagreement_index": 0.67, "grade": "DISAGREEMENT", "insufficient": false,
         "latest_verified_at": "2026-09-30T12:00:00Z"}
      ]
    }
  ]
}
```
숫자는 형식 예시다. 가중치는 클라이언트 상태(URL query `w=RIDE:5,NVH:4`)이며 서버는 총점을 계산하지 않는다.

### POST /api/v1/events
```json
{"session_id": "uuid", "content_id": "uuid", "event_name": "WEIGHT_CHANGE",
 "dimension": "NVH", "payload": {"from": 3, "to": 5}, "channel_ref": "organic_google"}
```

## 4. 에이전트 규약

에이전트는 "거대한 운영 AI 하나"가 아니라 입출력·권한이 고정된 작은 작업자다. 모두 `src/lib/agents/<name>.ts`에 있고, 프롬프트는 `prompts/<name>.md`(frontmatter `version`)에서 읽는다. 모든 호출은 `workflow_runs`에 한 행을 남긴다.

| 에이전트 | 입력 → 출력 | 자동화 | 호출 상한 | 실패 처리 |
|---|---|---|---|---|
| Ingestor (코드) | source → 정제 텍스트, Storage 저장, review 행 | ARTICLE AUTO / MANUAL HUMAN | fetch 1회 | fetch_error 기록 → MANUAL_TEXT 안내 |
| Entity Parser (LLM) | 본문 → `{generation_candidate, reviewed_trim_candidate, market, confidence}` | AUTO | 1 | 신뢰도 미달 시 review NEEDS_HUMAN |
| Extractor (LLM) | 본문(청크) + taxonomy → `ExtractorOutput` | AUTO | ≤3 (청크 수) | Zod 실패 → 재시도 ≤2 → NEEDS_HUMAN |
| Matcher (코드+LLM) | reviewed_trim_candidate + KR trims → mapping 후보 + confidence | SEMI | 2 | < threshold → NEEDS_HUMAN |
| Verifier (코드) | FACT claim + trims/price_history → VERIFIED/CONFLICT 후보 | SEMI | 0 (LLM 없음) | 최종 확정은 HUMAN |
| Analyst (코드) | `review_dimension_votes` → `consensus_snapshots` | AUTO | 0 | 결정론, 재현성 테스트 |
| Writer (LLM) | consensus + APPROVED claims + trims → `WriterOutput` | AUTO 초안 | 1 | 미인용 문장 → 422 |
| Lint (코드) | WriterOutput → 금지 표현·미인용 검사 | AUTO | 0 | 실패 시 DRAFT 저장 불가 |

### ExtractorOutput (Zod, `packages/schemas/agents.ts`)
```ts
{
  review: { generation_candidate: { brand: string; model: string; code: string | null },
            reviewed_trim_candidate: string | null, market_code: 'KR'|'US'|'UK'|'DE',
            summary: string, test_conditions: Record<string, unknown> },
  claims: Array<{
    dimension: ClaimDimension,            // DIMENSIONS_GLOBAL만 허용. KR 축 추출 금지
    polarity: 'POS'|'NEU'|'NEG',
    intensity: 1|2|3,
    claim_type: 'FACT'|'OPINION'|'COMPARISON',
    paraphrase_ko: string,                // ≤ 200자, 1인칭 금지
    original_excerpt: string | null,      // ≤ 200자
    trim_dependent: boolean,
    confidence: number,                   // 0..1
    evidence: { locator_type: 'PARAGRAPH'|'TIMESTAMP'|'QUOTE_HASH'|'PAGE'; locator_value: string }
  }>
}
```

### WriterOutput
```ts
{ sections: Array<{ section_key: string; text: string; claim_ids: string[]; trim_ids: string[] }> }
```
각 section의 `text`는 문장 단위로 분리해 검증하며, 문장마다 claim_ids 또는 trim_ids가 비어 있으면 `VALIDATION_FAILED`. `section_key`는 `summary, ride_consensus, …, disagreements, kr_delta, buyer_checklist` 중 하나.

### 비용·상한 (`config/agents.ts`, 값은 00_DECISIONS)
```ts
export const AGENT_LIMITS = {
  MAX_RETRIES: 2, MAX_AGENT_CALLS_PER_SOURCE: 6,
  MAX_INPUT_CHARS: 40_000, CHUNK_CHARS: 30_000,
  MATCH_CONFIDENCE_THRESHOLD: 0.85, COST_ALERT_USD_PER_SOURCE: 2.0,
  TEMPERATURE_EXTRACT: 0,
} as const;
```
호출 전 `workflow_runs`에서 해당 source의 호출 수와 비용 합을 확인한다. 상한 초과 시 호출하지 않고 review를 NEEDS_HUMAN으로 두고 사유를 기록한다.

## 5. 프롬프트 파일 규약 (`prompts/*.md`)
```
---
agent: extractor
version: 1.0.0
model_env: LLM_MODEL_EXTRACT
---
(시스템 프롬프트 본문)
```
`version`을 바꾸면 `workflow_runs.prompt_version`으로 성능 비교가 가능하다. 프롬프트 변경은 코드 변경과 같은 PR 규칙을 따른다.
