---
name: carlens-session
description: Run one carlens implementation session (ticket from prompts/sessions/NN_*.md) under the CLAUDE.md protocol — pre-flight checks, scope lock, guardrail tests, Korean end-of-session report, plan update. Use whenever a session ticket is given or the user says "session N", "세션 N", "/session".
---

# carlens-session

Run exactly ONE session ticket, end to end, and nothing beyond it.

## 1. Pre-flight (always, before any edit)
1. Read `CLAUDE.md`, `docs/00_DECISIONS.md`, `docs/10_IMPLEMENTATION_PLAN.md`.
2. Read the ticket `prompts/sessions/<NN>_*.md`. Restate in ≤5 lines: goal, in-scope, out-of-scope, acceptance criteria.
3. If the ticket is `00`, you are in Plan Mode: produce only `docs/10_IMPLEMENTATION_PLAN.md` and stop.
4. Run `pnpm test` (skip only if the repo has no package.json yet). A red baseline is reported, not fixed, unless the ticket says so.
5. Check `docs/10_IMPLEMENTATION_PLAN.md`: previous session must be marked done. If not, stop and say so.
6. Any value you need that is not in `docs/00_DECISIONS.md` → write `DECISION_NEEDED: <key>` to the report and stop before implementing the part that needs it.

## 2. Scope lock
- Implement only files the ticket names or clearly implies. If you believe something else is required, list it under "범위 밖 필요 항목" in the report; do not build it.
- Never touch `docs/00`–`05`. Propose changes as `DOC_CHANGE_PROPOSAL` in the report.
- Never create scaffolding for out-of-scope systems (see CLAUDE.md).
- Migrations only under `supabase/migrations/`, tested with `pnpm db:reset` before commit. Never edit an applied migration.

## 3. Guardrail checks before you call the session done
Run the ones that apply to the ticket; list each with pass/fail in the report.
- G1 No `SUPABASE_SERVICE_ROLE_KEY` reference outside `src/lib/db/server.ts`; build output grep returns nothing.
- G2 No direct `UPDATE … status` on sources/reviews/claims/contents outside `transition()`.
- G3 No `APPROVED` written by non-HUMAN actor (test exists and passes).
- G4 Consensus code imports no LLM client.
- G5 Writer output passes `validate-citations`; lint phrases file used.
- G6 Public routes query only `v_*`.
- G7 Agent calls bounded by `config/agents.ts`; `workflow_runs` written per call.
- G8 Non-PUBLISHED pages: preview token + noindex + not in sitemap.
- G9 No vehicle images, animations, winner/score UI.

## 4. Commit discipline
Small commits, one PR per session, conventional messages (`feat(schema): …`, `test(rls): …`). Never commit `.env*`.

## 5. End-of-session report (Korean, this exact order)
1. 변경 파일
2. 구현 내용
3. 마이그레이션 영향 (없으면 "없음")
4. 실행한 테스트와 결과 (명령어 포함)
5. 가드레일 체크 결과 (G1–G9 중 해당 항목)
6. Acceptance Criteria 충족 여부 (항목별 ✔/✘)
7. 발견된 문제 / 범위 밖 필요 항목
8. DECISION_NEEDED / DOC_CONFLICT / DOC_CHANGE_PROPOSAL (없으면 "없음")
9. rollback 방법
10. 다음 세션 진입 가능 여부

Then update `docs/10_IMPLEMENTATION_PLAN.md`: session row (status, summary, tests, next), and STOP. Do not start the next ticket.
