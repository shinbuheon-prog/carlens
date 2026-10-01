---
description: Run carlens session N from prompts/sessions (use: /session 3)
argument-hint: <session number 0-10>
---
Use the `carlens-session` skill.

Session number: $ARGUMENTS

Steps:
1. Find the ticket file `prompts/sessions/` whose name starts with the two-digit form of $ARGUMENTS (e.g. 3 → `03_*.md`). If none, stop and list available tickets.
2. If the number is 0, switch to Plan Mode behavior: produce only `docs/10_IMPLEMENTATION_PLAN.md` and stop.
3. Otherwise run the ticket under the carlens-session protocol: pre-flight → scope lock → implement → tests → guardrail checks → Korean report → update `docs/10_IMPLEMENTATION_PLAN.md` → stop.
