-- 2B: RLS (02 §7, 00 D-26). Release test #1: anon cannot read private tables.
begin;
select plan(16);

create temp table fx (k text primary key, v uuid);
insert into fx values
  ('editor', tests.create_user('EDITOR')),
  ('admin', tests.create_user('ADMIN')),
  ('other_editor', tests.create_user('EDITOR'));
insert into fx values
  ('claim', tests.make_claim(tests.make_review(tests.make_generation(), 'SYNTHETIC Pub', 'US'))),
  ('content', tests.make_publishable_content((select v from fx where k = 'admin')));
create function pg_temp.f(p text) returns uuid language sql as $$ select v from fx where k = p $$;

-- #1 anon: every base table in public is unreadable
create temp table anon_readable as
select c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and tests.run_as('anon', null, format('select 1 from %I limit 1', c.relname)) = 'OK';
select is((select count(*)::int from anon_readable), 0, '#1 anon cannot SELECT any public table');
select ok(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r') >= 26,
  'checked all 26+ base tables');

-- anon can read v_* views
select is(tests.run_as('anon', null, 'select 1 from v_consensus_latest limit 1'), 'OK', 'anon can read v_consensus_latest');
select is(tests.run_as('anon', null, 'select 1 from v_claim_public limit 1'), 'OK', 'anon can read v_claim_public');
select isnt(tests.run_as('anon', null, 'select 1 from review_dimension_votes limit 1'), 'OK',
  'anon cannot read review_dimension_votes (not a v_* view)');

-- EDITOR on the 02 §7 list
select is(tests.value_as('authenticated', pg_temp.f('editor'), 'select count(*)::text from claims'),
  (select count(*)::text from claims), 'EDITOR can SELECT claims');
select is(tests.value_as('authenticated', pg_temp.f('editor'), 'select count(*)::text from approvals'),
  '0', 'EDITOR sees no approvals rows');

-- approvals INSERT: ADMIN only
select isnt(
  tests.run_as('authenticated', pg_temp.f('editor'), format(
    $$insert into approvals (entity_type, entity_id, stage, decision, actor_user_id, entity_version, entity_hash)
      values ('content', %L, 'REVIEW_REQUIRED', 'APPROVE', %L, 1, 'x')$$,
    pg_temp.f('content'), pg_temp.f('editor'))),
  'OK', 'EDITOR cannot INSERT approvals');
select is(
  tests.run_as('authenticated', pg_temp.f('admin'), format(
    $$insert into approvals (entity_type, entity_id, stage, decision, actor_user_id, entity_version, entity_hash)
      values ('content', %L, 'REVIEW_REQUIRED', 'APPROVE', %L, 1, 'x')$$,
    pg_temp.f('content'), pg_temp.f('admin'))),
  'OK', 'ADMIN can INSERT approvals');

-- D-26: claim_verifications append-only, verifier = caller
select is(
  tests.run_as('authenticated', pg_temp.f('editor'), format(
    $$insert into claim_verifications (claim_id, method, result, verified_by) values (%L, 'HUMAN', 'VERIFIED', %L)$$,
    pg_temp.f('claim'), pg_temp.f('editor'))),
  'OK', 'D-26: EDITOR inserts a verification as itself');
select isnt(
  tests.run_as('authenticated', pg_temp.f('editor'), format(
    $$insert into claim_verifications (claim_id, method, result, verified_by) values (%L, 'HUMAN', 'VERIFIED', %L)$$,
    pg_temp.f('claim'), pg_temp.f('other_editor'))),
  'OK', 'D-26: EDITOR cannot record a verification as someone else');
select is(
  tests.value_as('authenticated', pg_temp.f('admin'), format(
    $$with u as (update claim_verifications set result = 'CONFLICT' where claim_id = %L returning 1)
      select count(*)::text from u$$, pg_temp.f('claim'))),
  '0', 'D-26: even ADMIN cannot UPDATE claim_verifications');
select is(
  tests.value_as('authenticated', pg_temp.f('editor'), format(
    $$with u as (update claim_verifications set result = 'CONFLICT' where claim_id = %L returning 1)
      select count(*)::text from u$$, pg_temp.f('claim'))),
  '0', 'D-26: EDITOR cannot UPDATE claim_verifications');
select is(
  tests.value_as('authenticated', pg_temp.f('editor'), format(
    $$with d as (delete from claim_verifications where claim_id = %L returning 1)
      select count(*)::text from d$$, pg_temp.f('claim'))),
  '0', 'D-26: EDITOR cannot DELETE claim_verifications');
select is(
  tests.value_as('authenticated', pg_temp.f('admin'), format(
    $$with d as (delete from claim_verifications where claim_id = %L returning 1)
      select count(*)::text from d$$, pg_temp.f('claim'))),
  '0', 'D-26: ADMIN cannot DELETE claim_verifications');
select is(
  (select string_agg(result::text, ',') from claim_verifications where claim_id = pg_temp.f('claim')),
  'VERIFIED', 'D-26: the verification row is still there and unchanged');

select * from finish();
rollback;
