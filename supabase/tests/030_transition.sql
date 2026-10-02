-- 2B: transition() — check order ① caller (FORBIDDEN) → ② non-HUMAN APPROVED
-- (HUMAN_APPROVAL_REQUIRED, C-01) → ③ state_transitions (TRANSITION_NOT_ALLOWED)
-- → ④ evidence / approvals → ⑤ gate. CLAUDE.md rule 1, 00 D-08, D-22, D-23.
begin;
select plan(22);

create temp table fx (k text primary key, v uuid);
insert into fx values
  ('editor', tests.create_user('EDITOR')),
  ('admin', tests.create_user('ADMIN')),
  ('agent_user', tests.create_user('SERVICE_AGENT')),
  ('no_users_row', tests.create_auth_user()),
  ('review', tests.make_review(tests.make_generation(), 'SYNTHETIC Pub', 'US', 'LINK_ONLY', 'ARTICLE', 'EXTRACTED'));
insert into fx values
  ('claim_ev', tests.make_claim((select v from fx where k = 'review'), p_approved => false)),
  ('claim_ev2', tests.make_claim((select v from fx where k = 'review'), p_approved => false)),
  ('claim_noev', tests.make_claim((select v from fx where k = 'review'), p_approved => false, p_with_evidence => false));

create function pg_temp.f(p text) returns uuid language sql as $$ select v from fx where k = p $$;

-- ① role × actor (D-22, T2.12)
select is(
  tests.run_as('service_role', null,
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'HUMAN', pg_temp.f('editor'))),
  'FORBIDDEN', 'D-22: service_role caller + actor HUMAN (forged) -> FORBIDDEN');
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('review', pg_temp.f('review'), 'NEEDS_HUMAN', 'SYSTEM')),
  'FORBIDDEN', 'D-22: authenticated caller + actor SYSTEM -> FORBIDDEN');
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('review', pg_temp.f('review'), 'MATCHED', 'SERVICE_AGENT')),
  'FORBIDDEN', 'D-22: authenticated caller + actor SERVICE_AGENT -> FORBIDDEN');
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'HUMAN', pg_temp.f('admin'))),
  'FORBIDDEN', 'D-22: authenticated + HUMAN with someone else''s id -> FORBIDDEN');
select is(
  tests.run_as('authenticated', pg_temp.f('no_users_row'),
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'HUMAN', pg_temp.f('no_users_row'))),
  'FORBIDDEN', 'D-08: actor not in users -> FORBIDDEN');
select is(
  tests.run_as('authenticated', pg_temp.f('agent_user'),
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'HUMAN', pg_temp.f('agent_user'))),
  'FORBIDDEN', 'D-08: users.app_role SERVICE_AGENT cannot act as HUMAN');
select is(
  tests.run_as('anon', null,
    tests.transition_sql('review', pg_temp.f('review'), 'NEEDS_HUMAN', 'SYSTEM')),
  'permission denied for function transition', 'anon cannot execute transition()');

-- ② C-01: SERVICE_AGENT -> APPROVED (caller check passes as service_role)
select is(
  tests.run_as('service_role', null,
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'SERVICE_AGENT')),
  'HUMAN_APPROVAL_REQUIRED', 'C-01: SERVICE_AGENT -> APPROVED raises HUMAN_APPROVAL_REQUIRED');
select is(
  tests.run_as('service_role', null,
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'SYSTEM')),
  'HUMAN_APPROVAL_REQUIRED', 'C-01: SYSTEM -> APPROVED raises HUMAN_APPROVAL_REQUIRED');

-- ④ claim approval requires evidence (D-08)
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('claim', pg_temp.f('claim_noev'), 'APPROVED', 'HUMAN', pg_temp.f('editor'))),
  'VALIDATION_FAILED', 'D-08: claim with 0 evidence cannot be APPROVED');
select is((select status::text from claims where id = pg_temp.f('claim_noev')), 'EXTRACTED',
  'evidence-less claim stays EXTRACTED');

-- success: authenticated EDITOR + HUMAN + own id
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'APPROVED', 'HUMAN', pg_temp.f('editor'))),
  'OK', 'D-22: authenticated EDITOR + HUMAN + own id approves claim with evidence');
select is((select status::text from claims where id = pg_temp.f('claim_ev')), 'APPROVED', 'claim is APPROVED');
select is(
  (select job_type || '/' || status || '/' || actor_type || '/' || from_state || '->' || to_state
   from workflow_runs where entity_id = pg_temp.f('claim_ev') order by started_at desc limit 1),
  'TRANSITION/SUCCEEDED/HUMAN/EXTRACTED->APPROVED', 'transition writes a workflow_runs row');

-- D-08 / D-23: APPROVED claim content is immutable, status change still allowed
select throws_ok(
  format($$update claims set paraphrase_ko = 'changed' where id = %L$$, pg_temp.f('claim_ev')),
  null, 'CLAIM_IMMUTABLE', 'D-23: UPDATE of an APPROVED claim''s content -> CLAIM_IMMUTABLE');
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    format($$update claims set polarity = 'NEG' where id = %L$$, pg_temp.f('claim_ev'))),
  'CLAIM_IMMUTABLE', 'D-23: EDITOR cannot edit an APPROVED claim either');
select is(
  tests.run_as('authenticated', pg_temp.f('admin'),
    tests.transition_sql('claim', pg_temp.f('claim_ev'), 'REJECTED', 'HUMAN', pg_temp.f('admin'))),
  'OK', 'APPROVED -> REJECTED is still allowed');

-- G2: status changes only via transition()
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    format($$update claims set status = 'APPROVED' where id = %L$$, pg_temp.f('claim_ev2'))),
  'TRANSITION_NOT_ALLOWED', 'G2: direct UPDATE of claims.status is blocked');
select is(
  tests.run_as('service_role', null,
    format($$update reviews set status = 'MAPPED' where id = %L$$, pg_temp.f('review'))),
  'TRANSITION_NOT_ALLOWED', 'G2: service_role cannot UPDATE status directly either');

-- BEGIN expected transitions
-- Transcribed from docs/02_DATA_MODEL.md §6 (not read from the state_transitions table).
-- tests/transitions-doc.test.ts parses §6 of the doc and fails if this list differs.
create temp table expected_transitions (
  entity_type text, from_state text, to_state text, allowed_actor actor_type);
insert into expected_transitions values
  ('source', 'NEW', 'RIGHTS_CHECK', 'HUMAN'),
  ('source', 'NEW', 'RIGHTS_CHECK', 'SYSTEM'),
  ('source', 'RIGHTS_CHECK', 'INGESTED', 'SYSTEM'),
  ('source', 'RIGHTS_CHECK', 'INGESTED', 'SERVICE_AGENT'),
  ('source', 'RIGHTS_CHECK', 'ARCHIVED', 'HUMAN'),
  ('source', 'INGESTED', 'EXTRACTED', 'SERVICE_AGENT'),
  ('source', 'EXTRACTED', 'ARCHIVED', 'HUMAN'),
  ('review', 'EXTRACTED', 'MATCHED', 'SERVICE_AGENT'),
  ('review', 'EXTRACTED', 'NEEDS_HUMAN', 'SERVICE_AGENT'),
  ('review', 'EXTRACTED', 'NEEDS_HUMAN', 'SYSTEM'),
  ('review', 'MATCHED', 'MAPPED', 'HUMAN'),
  ('review', 'NEEDS_HUMAN', 'MAPPED', 'HUMAN'),
  ('claim', 'EXTRACTED', 'APPROVED', 'HUMAN'),
  ('claim', 'EXTRACTED', 'REJECTED', 'HUMAN'),
  ('claim', 'APPROVED', 'REJECTED', 'HUMAN'),
  ('content', 'IDEA', 'INGESTED', 'SYSTEM'),
  ('content', 'INGESTED', 'DRAFT', 'SERVICE_AGENT'),
  ('content', 'INGESTED', 'DRAFT', 'HUMAN'),
  ('content', 'DRAFT', 'FACT_CHECK', 'SYSTEM'),
  ('content', 'FACT_CHECK', 'RIGHTS_CHECK', 'HUMAN'),
  ('content', 'FACT_CHECK', 'DRAFT', 'HUMAN'),
  ('content', 'RIGHTS_CHECK', 'REVIEW_REQUIRED', 'HUMAN'),
  ('content', 'RIGHTS_CHECK', 'DRAFT', 'HUMAN'),
  ('content', 'REVIEW_REQUIRED', 'APPROVED', 'HUMAN'),
  ('content', 'REVIEW_REQUIRED', 'DRAFT', 'HUMAN'),
  ('content', 'APPROVED', 'SCHEDULED', 'HUMAN'),
  ('content', 'APPROVED', 'SCHEDULED', 'SYSTEM'),
  ('content', 'SCHEDULED', 'PUBLISHED', 'SYSTEM'),
  ('content', 'PUBLISHED', 'UPDATE_REQUIRED', 'SYSTEM'),
  ('content', 'PUBLISHED', 'UPDATE_REQUIRED', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'DRAFT', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'DRAFT', 'SYSTEM'),
  ('content', 'PUBLISHED', 'ARCHIVED', 'HUMAN'),
  ('content', 'UPDATE_REQUIRED', 'ARCHIVED', 'HUMAN');
-- END expected transitions

select set_eq('select entity_type, from_state, to_state, allowed_actor from state_transitions',
              'select entity_type, from_state, to_state, allowed_actor from expected_transitions',
              'state_transitions table equals the docs/02 §6 transition table');

-- ③ every (entity, from, to, actor) combination behaves as docs/02 §6 says.
-- Expected outcomes come from expected_transitions, never from transition() itself.
create temp table mismatches (combo text, expected text, got text);
create temp table combos_run (combo text);
do $$
declare
  ent record;
  st text;
  tgt text;
  act actor_type;
  id uuid;
  rv uuid := tests.make_review(tests.make_generation(), 'SYNTHETIC Pub', 'US', 'LINK_ONLY', 'ARTICLE', 'EXTRACTED');
  editor uuid := (select v from fx where k = 'editor');
  expected text;
  got text;
begin
  for ent in
    select * from (values ('source', 'sources', 'source_status'),
                          ('review', 'reviews', 'review_status'),
                          ('claim', 'claims', 'claim_status'),
                          ('content', 'contents', 'content_status')) as e(name, tbl, enum_type)
  loop
    for st in execute format('select unnest(enum_range(null::%I))::text', ent.enum_type) loop
      for tgt in execute format('select unnest(enum_range(null::%I))::text', ent.enum_type) loop
        foreach act in array enum_range(null::actor_type) loop
          -- fresh entity in state st
          if ent.name = 'source' then
            insert into sources (source_type, canonical_url, url_hash, ingestion_method)
            values ('ARTICLE', 'https://synthetic-fixture.invalid/t', 'syn-' || tests.rand(), 'MANUAL_TEXT')
            returning sources.id into id;
          elsif ent.name = 'review' then
            insert into reviews (generation_id) values (null) returning reviews.id into id;
          elsif ent.name = 'claim' then
            id := tests.make_claim(rv, p_approved => false);
          else
            insert into contents (page_type, generation_ids, slug, canonical_path, body)
            values ('VEHICLE_HUB', array[gen_random_uuid()], 's', '/syn/' || tests.rand(), '{"sections":[]}')
            returning contents.id into id;
          end if;
          perform tests.force_status(ent.tbl, id, st);

          if tgt = 'APPROVED' and act <> 'HUMAN' then
            expected := 'HUMAN_APPROVAL_REQUIRED';
          elsif exists (select 1 from expected_transitions s
                        where s.entity_type = ent.name and s.from_state = st
                          and s.to_state = tgt and s.allowed_actor = act) then
            expected := case
              when ent.name = 'content' and tgt = 'APPROVED' then 'VALID_APPROVAL_NOT_FOUND'
              when ent.name = 'content' and tgt = 'PUBLISHED' then 'PUBLISH_GATE_FAILED'
              else 'OK' end;
          else
            expected := 'TRANSITION_NOT_ALLOWED';
          end if;

          if act = 'HUMAN' then
            got := tests.run_as('authenticated', editor, tests.transition_sql(ent.name, id, tgt, act, editor));
          else
            got := tests.run_as('service_role', null, tests.transition_sql(ent.name, id, tgt, act));
          end if;

          insert into combos_run values (format('%s %s->%s %s', ent.name, st, tgt, act));
          if got is distinct from expected then
            insert into mismatches values (format('%s %s->%s %s', ent.name, st, tgt, act), expected, got);
          end if;
        end loop;
      end loop;
    end loop;
  end loop;
end $$;

select is((select count(*)::int from combos_run), 513,
  'all 513 combinations were exercised (5²·3 + 4²·3 + 3²·3 + 11²·3)');
select is((select count(*)::int from mismatches), 0,
  'every state × state × actor combination matches state_transitions (513 combos)');

select * from finish();
rollback;
