# CLAUDE.md — carlens (Automotive Review Intelligence, V1)

## What this is
A vehicle review-intelligence product. The core asset is a provenance-tracked
claim graph (source → review → atomic claim → evidence → KR trim mapping →
deterministic consensus). Pages are renderings of that data, never the product.

## Source of truth
- `PRODUCT.md` — what carlens is and is not. 판단이 흔들리면 PRODUCT.md.
- `docs/00_DECISIONS.md` — every configurable value. Never invent a value that
  belongs here; if missing, stop and report `DECISION_NEEDED: <key>`.
- `docs/01_PRD.md`, `02_DATA_MODEL.md`, `03_API_AND_AGENTS.md`, `04_SCREENS.md`,
  `05_GUARDRAILS.md` — requirements. You do NOT edit these. If a requirement
  is wrong, impossible, or conflicting, report `DOC_CONFLICT` /
  `DOC_CHANGE_PROPOSAL` in your report and stop.
- `docs/10_IMPLEMENTATION_PLAN.md` — yours. Keep it current every session.
- `prompts/sessions/*.md` — the ticket for each session. Run exactly one per session.

## Scope: V1 (P0) + Phase 2 (docs/00 D-80~D-87)
Review Intelligence (TIER_A) targets: BMW 5 Series G60, Mercedes-Benz E-Class
W214 (KR market trims), then the TIER_A_LIST in docs/00 D-87.
Phase 2: TIER_B browse catalog (~55 model lines: official KR trims/prices,
specs, rights-checked photos, verified review links; no consensus, no score)
+ Discovery layer (/discover, hub header, Next Car, Dream Garage). Follow
docs/10 §O session order.
In scope: schema+RLS, Source Inbox, ingestion (ARTICLE | MANUAL_NOTE |
MANUAL_TEXT), claim extraction, human claim review, FACT verification,
trim mapping desk, consensus, vehicle hub / global-reviews / compare pages,
approval state machine, analytics events, preview+publish.
Out of scope (do not build, do not scaffold, no placeholders): n8n, Make,
Zapier, Remotion, Instagram, Tistory, Naver auto-posting, YouTube upload API,
payments, Data API, B2B beyond Phase 3 ads (see below), newsletter/PII collection, insurance/lease leads,
overall "winner" score or recommended car, vehicle images other than
docs/00 D-83 sources (Commons with explicit license, OEM media images whose
terms a human checked), accounts/login or shared garages, personalized or
LLM recommendations, YouTube download or transcript scraping, autonomous
publishing, general-purpose crawler.

Phase 3 (2026-10-05, owner: 수익화 범위 확장, docs/00 D-98~D-103, PRODUCT.md): IN scope —
ad slots labelled "광고" only in hub_footer / brand_footer / partners (D-98 ads firewall),
official-dealer channel links labelled "광고" on /partners/dealers (D-101), offline claim
extraction imported for human review (D-100), video scene assets generated from public
data only, no rendering or upload (D-102). Still OUT: payments or contract handling in
the app, leads/PII/contact forms, selling rank or recommendation, ads inside consensus,
evidence, compare or report surfaces.
Video libraries (Remotion etc.) stay OUT until D-106 is decided; ffmpeg is allowed as a build tool (scripts/video/assemble.sh).

## Hard rules
1. Agents never create APPROVED. For contents, only `transition()` with actor
   HUMAN and a matching `approvals.entity_hash` row can. For claims, only
   `transition()` with actor HUMAN (actor_user_id = auth.uid(), verified in
   users with app_role ADMIN/EDITOR) and ≥1 `claim_evidence` row can, and an APPROVED
   claim's content is immutable. Test this in every session that touches state.
2. No claim is public without ≥1 `claim_evidence` row and status APPROVED.
   The DB enforces it too: `check_publish_gate(content_id)` must be true
   before any PUBLISHED transition (claim → evidence → review → source chain,
   rights, mapping 100%, gate thresholds from config).
3. Consensus is computed in `packages/consensus` (pure TS) from
   `review_dimension_votes` (SQL view). Never by an LLM. One review × dimension
   = one vote. GLOBAL and KR_APPLICABLE are separate. Store `algorithm_version`.
4. Every Writer sentence carries `claim_ids` or `trim_ids`; the validator
   rejects content with uncited sentences.
5. Service-role key: server only (`src/lib/db/server.ts`). Never in client
   bundles, `NEXT_PUBLIC_*`, logs, or analytics.
6. Public routes read only `v_*` views. Admin routes require Supabase Auth
   and `app_role IN ('ADMIN','EDITOR')`.
7. Never fabricate vehicles, trims, prices, sources, reviewers or claims.
   Test fixtures live in `tests/fixtures` and are clearly synthetic.
8. Migrations: SQL files in `supabase/migrations`, tested on `supabase start`
   before any push. Never modify a migration that has been pushed.
9. Trim mapping with confidence < `MATCH_CONFIDENCE_THRESHOLD` goes to
   NEEDS_HUMAN. Never auto-publish an inferred mapping.
10. Non-PUBLISHED content renders only with a valid `preview_token`,
    `noindex`, and never appears in the sitemap.
11. Agent calls are bounded by `config/agents.ts`: MAX_AGENT_CALLS_PER_SOURCE,
    MAX_INPUT_CHARS (chunk, never truncate), MAX_RETRIES. After retries are
    exhausted → NEEDS_HUMAN. Every call writes a `workflow_runs` row with
    model_id, prompt_version, tokens, latency_ms, cost_usd, status, error.
12. ARTICLE fetch failure (robots, paywall, JS rendering, markup, network) is
    recorded and the source is offered MANUAL_TEXT. Never bypass access
    controls; never grow ingestion into a crawler.
13. Review-intelligence surfaces (compare table, evidence drawer, consensus
    sections of hub/global-reviews) stay a data product: per-dimension
    pos/neu/neg bars, disagreement grade, KR applicability badge, source
    count, verified_at; no animations, no magazine-style cards, no photos.
    Browse surfaces (/discover, hub header, garage, price ladder) may use
    cards, infographics and photos from docs/00 D-83 only (human_checked,
    attribution shown), respecting prefers-reduced-motion. No overall
    score, winner or recommended car on any surface. Browse surfaces only
    combine approved/verified data; they never create new facts.
    Priority: correctness > provenance > testability > maintainability > polish.

## Stack (fixed)
Node 24 이상 필수(테스트·DB 테스트는 Node 20에서 실패함).
pnpm monorepo · Next.js App Router (apps/web: public + /admin + /api/v1)
· TypeScript strict · Tailwind · Supabase (Postgres, Auth, private Storage)
· Zod schemas in packages/schemas · Anthropic API via `src/lib/agents/*` with
prompts from `prompts/*.md` · Vitest, Playwright, Supabase CLI local DB
· Vercel deploy. No Edge Functions, no Prisma/Drizzle, no extra UI kit.

## Build order (do not reorder)
domain enums/types → migrations (2A schema → 2B RLS/transition → 2C views,
one PR) → synthetic fixtures → Source Inbox → Extractor contract → Claim
Review → Trim Mapping → Consensus → public views/APIs → Compare/Hub/
Global-reviews pages → analytics events → Writer + publish gate + E2E.

## Session protocol
- Start: read `docs/10_IMPLEMENTATION_PLAN.md`, run `pnpm test`, state what
  you will do in ≤5 lines, wait for OK only if the plan changed.
- One task per session. One PR per session. Small commits.
- End with a report in Korean: changed files · migration impact · tests run
  and results · acceptance criterion met? · rollback · next session ready?
  Then update `10_IMPLEMENTATION_PLAN.md` (done / next / blocked).
- Unknown value → `DECISION_NEEDED: <key>`; conflicting docs → `DOC_CONFLICT`;
  do not guess, do not silently reinterpret.
- The `/session <n>` command (`.claude/commands/session.md`) loads the ticket
  and the `carlens-session` skill enforces this protocol.

## Commands
pnpm dev · pnpm test · pnpm db:start · pnpm db:reset · pnpm db:types
· pnpm seed · pnpm validate:citations · pnpm e2e
