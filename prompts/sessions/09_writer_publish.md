Session 8을 승인한다. 이제 Session 9만 실행하라.

목표: Writer, citation 검증, Lint, Publish Queue, 승인·게시 E2E.
범위: src/lib/agents/writer.ts(prompts/writer.md, WriterOutput), scripts/validate-citations.ts(문장 단위 claim_ids/trim_ids 검사, 실패 시 저장 거부), config/lint-phrases.ts 기반 1인칭·일반화 표현 lint, POST /api/v1/admin/contents, /admin/publish(11 상태 보드, 미리보기 링크, publish_gate_report 표시, 승인 버튼은 게이트 통과+REVIEW_REQUIRED일 때만 활성, 승인 이력), POST /admin/approvals(entity_hash), /contents/{id}/transition, POST /admin/publications(Idempotency-Key, SCHEDULED→PUBLISHED, ISR revalidate).

완료 조건: E2E 1개(픽스처→추출→승인→매핑→재계산→초안→승인→PUBLISHED→공개 URL 200+이벤트) · 미인용 문장 422(테스트 8) · 게이트 미충족 콘텐츠 승인 불가 · evidence 제거 시 게이트 false + 전이 실패(테스트 13) · 승인 후 수정 시 해시 실패(테스트 4) · 빌드 산출물에 service role 키 없음(테스트 9) · pnpm test·pnpm e2e 통과.
