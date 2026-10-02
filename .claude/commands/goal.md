---
description: Advance the V1 build one session toward goal/goal.json (repeatable; use with /loop)
---
Use the `carlens-session` skill for the session itself. This command only decides WHICH session and wraps it.

1. Read `goal/goal.json` and `goal/lessons.md`. Run `node scripts/goal/status.mjs --checks`.
2. Act on the NEXT line:
   - `FIX: …` → fix the failing check on the current session branch first, re-run the checks, add a line to `goal/lessons.md` (what broke, why, how to avoid it).
   - `HUMAN Sx: …` → do not code. Print the human steps in Korean and stop the loop (ScheduleWakeup stop if in /loop).
   - `RUN Sx …` / `CONTINUE Sx …` →
     a. Create or switch to the session branch on top of the previous session branch (never on master unless it is S3).
     b. Set the session `status` to `in_progress` in `goal/goal.json`.
     c. `node scripts/goal/snap.mjs --session Sx --phase before` (only when no before shots exist yet).
     d. Run ticket `prompts/sessions/<ticket>_*.md` under the carlens-session protocol (pre-flight → implement → tests → guardrails → Korean report → docs/10 update).
     e. `node scripts/goal/snap.mjs --session Sx --phase after`, then look at the after shots once and fix anything visibly broken (one pass).
     f. Status → `human_wait` if the session has human steps left, else `done`. Commit, push, open the PR (never merge).
   - `GOAL REACHED` → write the V1 완료 보고 in docs/10 if missing, stop the loop.
3. End with: session, PR link, before/after README path, checks summary, NEXT line.
