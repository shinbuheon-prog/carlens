Session 9를 승인한다. 이제 Session 10만 실행하라.

목표: 실제 데이터 E2E 보조와 배포.
사람이 실제 소스 16개를 등록하고 검수한다. 너는 진행 중 발견된 버그만 고치고 새 기능을 추가하지 마라. Vercel·Supabase 환경변수 체크리스트와 원격 마이그레이션 push 절차를 README에 적어라(supabase start → reset → migrations → DB tests → db types → app tests → push). 운영 DB에 데이터를 직접 쓰지 마라. 운영 DB에서 사람 시간(차량 1대당)을 workflow_runs로 계산하는 SQL을 scripts/report-human-time.sql로 추가하라.

완료 조건: G60/W214 compare 페이지가 check_publish_gate를 통과해 PUBLISHED · 차량 1대당 사람 시간이 계산됨 · docs/10_IMPLEMENTATION_PLAN.md에 V1 완료 보고.
