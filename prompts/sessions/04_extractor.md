Session 3을 승인한다. 이제 Session 4만 실행하라.

목표: Entity Parser, Extractor, Claim Review 화면.
범위: src/lib/agents/{entity_parser,extractor}.ts (prompts/*.md frontmatter version 사용, Zod 검증, 청크 분할(MAX_INPUT_CHARS/CHUNK_CHARS), 재시도 ≤MAX_RETRIES, 소스당 호출 상한 MAX_AGENT_CALLS_PER_SOURCE, workflow_runs 기록(tokens, latency_ms, cost_usd), 상한 초과·실패 시 review NEEDS_HUMAN), POST …/sources/{id}/extract, /admin/claims?review=(소스 컨텍스트, claim 테이블 인라인 수정, 승인/거부+사유, 일괄 승인, evidence locator 표시, 수정 전후 workflow_runs 기록).

완료 조건: 픽스처 리뷰 4편에서 claim 생성(테스트는 고정 응답 mock) · 모든 claim에 claim_evidence ≥1 · 화면 수정·승인·거부가 DB 반영 · 호출 상한 테스트(14번) 통과 · KR 축 dimension은 Zod에서 거부 · pnpm test 통과.
금지: 검증, 매핑, consensus.
