Session 1을 승인한다. 이제 Session 2만 실행하라.

목표: 전체 스키마 마이그레이션, RLS, state_transitions 시드, transition()·content_hash()·check_publish_gate() 함수, 뷰.
기준: docs/02_DATA_MODEL.md 전체, docs/00_DECISIONS.md §5·§7.

내부 체크포인트 3개로 나누되 PR은 하나:
  2A 스키마(enum·테이블·인덱스·app_config) → 로컬 reset 통과 후 커밋
  2B RLS + state_transitions 시드 + transition() + content_hash() + approvals → 테스트 통과 후 커밋
  2C 뷰(review_dimension_votes, v_vehicle_hub, v_consensus_latest, v_compare, v_claim_public) + check_publish_gate()/publish_gate_report() → 테스트 통과 후 커밋
각 체크포인트 끝에 한 줄로 상태 보고 후 계속 진행.

완료 조건 (supabase start 로컬 DB, supabase/tests):
(a) anon은 v_* 외 SELECT 불가
(b) SERVICE_AGENT actor로 transition(…,'APPROVED') → 예외 HUMAN_APPROVAL_REQUIRED
(c) HUMAN + 유효 approvals 행이 있을 때만 APPROVED 성공
(d) 승인 후 body 변경 → content_hash 불일치 → PUBLISHED 전이 실패
(e) state_transitions에 없는 전이 → TRANSITION_NOT_ALLOWED (테이블 순회 자동 테스트)
(f) check_publish_gate: evidence 없는 claim 포함 시 false, 사유가 publish_gate_report에 표시
(g) pnpm db:types로 타입 생성, pnpm test 통과

금지: 앱 코드, UI, 원격 push.
보고 형식은 Session 1과 동일.
