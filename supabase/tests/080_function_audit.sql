-- Function privileges and shared trigger functions (PR #4 review items 1 and 4).
-- Structural checks catch new functions/attachments; behavioural checks fire every
-- shared trigger on every table it is attached to.
begin;
select plan(19);

-- 1) SECURITY DEFINER functions: fixed search_path, no EXECUTE for anon / PUBLIC
create temp table secdef as
select p.oid, p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef;

select set_eq('select proname::text from secdef',
  array['app_config_num', 'check_publish_gate', 'content_hash', 'current_app_role',
        'is_admin', 'is_editor', 'publish_gate_report', 'replace_consensus_snapshots', 'transition', 'event_rate_check'],  -- 0014, 0016 reviewed: service_role only
  'known SECURITY DEFINER functions (a new one must be reviewed and added here)');
-- 0013: search_path = public, pg_temp (pg_temp explicitly last)
select is((select count(*)::int from secdef s join pg_proc p on p.oid = s.oid
           where not coalesce(p.proconfig @> array['search_path=public, pg_temp'], false)),
  0, 'every SECURITY DEFINER function pins search_path = public, pg_temp');
select is((select count(*)::int from secdef s join pg_proc p on p.oid = s.oid
           cross join lateral (select c from unnest(p.proconfig) c where c like 'search_path=%') sp
           where (string_to_array(replace(substr(sp.c, length('search_path=') + 1), ' ', ''), ','))[
                   cardinality(string_to_array(replace(substr(sp.c, length('search_path=') + 1), ' ', ''), ','))]
                 <> 'pg_temp'),
  0, 'pg_temp is the last search_path entry of every SECURITY DEFINER function');
select is((select count(*)::int from secdef where has_function_privilege('anon', oid, 'execute')),
  0, 'anon has no EXECUTE on any SECURITY DEFINER function');
select is((select count(*)::int from secdef s join pg_proc p on p.oid = s.oid
           where exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                         where a.grantee = 0 and a.privilege_type = 'EXECUTE')),
  0, 'PUBLIC has no EXECUTE on any SECURITY DEFINER function');
select is(tests.run_as('anon', null, format('select check_publish_gate(%L)', gen_random_uuid())),
  'permission denied for function check_publish_gate', 'anon cannot call check_publish_gate()');
select is(tests.run_as('anon', null, format('select publish_gate_report(%L)', gen_random_uuid())),
  'permission denied for function publish_gate_report', 'anon cannot call publish_gate_report()');

-- 4) shared trigger functions: attachments and the columns they read
create temp table trig as
select p.proname::text as fn, c.relname::text as tbl
from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not t.tgisinternal;

select set_eq($$select tbl from trig where fn = 'set_updated_at'$$,
  array['assets', 'claims', 'contents', 'discovery_edges', 'generations', 'reviewers', 'sources', 'trims', 'users',
        'vehicle_images', 'vehicles'],
  'set_updated_at is attached to exactly these 11 tables (0018 adds vehicle_images, discovery_edges)');
select is((select count(*)::int from trig t where fn = 'set_updated_at'
           and not exists (select 1 from information_schema.columns c
                           where c.table_schema = 'public' and c.table_name = t.tbl and c.column_name = 'updated_at')),
  0, 'every set_updated_at table has updated_at');
select set_eq($$select tbl from trig where fn = 'guard_status_column'$$,
  array['claims', 'contents', 'reviews', 'sources'],
  'guard_status_column is attached to exactly these 4 tables');
select is((select count(*)::int from trig t where fn = 'guard_status_column'
           and not exists (select 1 from information_schema.columns c
                           where c.table_schema = 'public' and c.table_name = t.tbl and c.column_name = 'status')),
  0, 'every guard_status_column table has status');
select set_eq($$select tbl from trig where fn = 'trim_mappings_require_all_dimensions'$$,
  array['trim_mapping_dimensions', 'trim_mappings'],
  'the 14-dimension trigger is attached to trim_mappings and trim_mapping_dimensions');

-- behaviour: set_updated_at fires on all 9 tables
create temp table fx (k text primary key, v uuid);
insert into fx values ('gen', tests.make_generation());
insert into fx values ('review', tests.make_review((select v from fx where k = 'gen'), 'SYNTHETIC Pub', 'US', p_review_status => 'EXTRACTED'));
insert into fx values
  ('user', tests.create_user('EDITOR')),
  ('trim', tests.make_kr_trim((select v from fx where k = 'gen'))),
  ('claim', tests.make_claim((select v from fx where k = 'review'), p_approved => false));
insert into reviewers (display_name) values ('SYNTHETIC Reviewer');
insert into contents (page_type, generation_ids, slug, canonical_path, body)
  values ('VEHICLE_HUB', array[(select v from fx where k = 'gen')], 's', '/syn/audit', '{"sections":[]}');
insert into assets (rights_status) values ('OWN');

create temp table touched (tbl text, ok boolean);
do $$
declare
  t text;
  old_ts constant timestamptz := '2000-01-01T00:00:00Z';
  ts timestamptz;
begin
  foreach t in array array['assets', 'claims', 'contents', 'generations', 'reviewers',
                           'sources', 'trims', 'users', 'vehicles'] loop
    -- RETURNING shows the row after BEFORE triggers ran
    execute format('update %I set updated_at = %L where id = (select id from %I order by created_at desc limit 1) returning updated_at',
                   t, old_ts, t) into ts;
    insert into touched values (t, ts > old_ts);
  end loop;
end $$;
select is((select count(*)::int from touched where ok), 9, 'set_updated_at overrides updated_at on all 9 tables');

-- behaviour: guard_status_column on all 4 tables (insert in a non-initial state, direct status update)
create temp table guarded (stmt text, got text);
insert into guarded values
  ('insert source as INGESTED', tests.run_as('service_role', null,
     $$insert into sources (source_type, canonical_url, url_hash, ingestion_method, status)
       values ('ARTICLE', 'https://synthetic-fixture.invalid/g', 'syn-guard', 'MANUAL_TEXT', 'INGESTED')$$)),
  ('insert review as MAPPED', tests.run_as('service_role', null,
     $$insert into reviews (status) values ('MAPPED')$$)),
  ('insert claim as APPROVED', tests.run_as('service_role', null, format(
     $$insert into claims (review_id, dimension, polarity, claim_type, paraphrase_ko, status)
       values (%L, 'RIDE', 'POS', 'OPINION', 'x', 'APPROVED')$$, (select v from fx where k = 'review')))),
  ('insert content as PUBLISHED', tests.run_as('service_role', null,
     $$insert into contents (page_type, generation_ids, slug, canonical_path, body, status)
       values ('VEHICLE_HUB', array[gen_random_uuid()], 's', '/syn/guard', '{}', 'PUBLISHED')$$)),
  ('update source status', tests.run_as('service_role', null, format(
     $$update sources set status = 'ARCHIVED' where id = (select source_id from reviews where id = %L)$$,
     (select v from fx where k = 'review')))),
  ('update review status', tests.run_as('service_role', null, format(
     $$update reviews set status = 'MAPPED' where id = %L$$, (select v from fx where k = 'review')))),
  ('update claim status', tests.run_as('service_role', null, format(
     $$update claims set status = 'REJECTED' where id = %L$$, (select v from fx where k = 'claim')))),
  ('update content status', tests.run_as('service_role', null,
     $$update contents set status = 'PUBLISHED' where canonical_path = '/syn/audit'$$));
select is((select count(*)::int from guarded where got = 'TRANSITION_NOT_ALLOWED'), 8,
  'guard_status_column blocks non-initial inserts and direct status updates on all 4 tables');

-- behaviour: the 14-dimension trigger on both tables (insert/update/delete paths)
insert into trims (generation_id, market_code, name) values ((select v from fx where k = 'gen'), 'US', 'SYNTHETIC audit trim');
create function pg_temp.mapping() returns uuid language plpgsql as $$
declare m uuid;
begin
  insert into trim_mappings (review_trim_id, kr_trim_id, equivalence, status)
  values ((select id from trims where name = 'SYNTHETIC audit trim'), (select v from fx where k = 'trim'), 'CLOSE', 'CONFIRMED')
  returning id into m;
  insert into trim_mapping_dimensions (mapping_id, dimension, applicability)
  select m, d, 'APPLICABLE' from unnest(enum_range(null::claim_dimension)) d;
  return m;
end $$;
insert into fx values ('mapping', pg_temp.mapping());
set constraints all immediate;

select lives_ok(
  format($$update trim_mapping_dimensions set applicability = 'PARTIAL' where mapping_id = %L and dimension = 'RIDE'$$,
         (select v from fx where k = 'mapping')),
  'UPDATE of a dimension row on a CONFIRMED mapping keeps 14 rows and passes');
select throws_ok(
  format($$delete from trim_mapping_dimensions where mapping_id = %L and dimension = 'RIDE'$$,
         (select v from fx where k = 'mapping')),
  null, 'VALIDATION_FAILED', 'DELETE leaving 13 rows on a CONFIRMED mapping is rejected');
select lives_ok(
  format($$delete from trim_mappings where id = %L$$, (select v from fx where k = 'mapping')),
  'deleting the whole mapping cascades its rows without a trigger error');

-- 0013 behaviour: a caller's temp `approvals` cannot shadow the real table inside transition()
insert into fx values ('shadow_editor', tests.create_user('EDITOR'));
insert into contents (page_type, generation_ids, slug, canonical_path, body)
  values ('VEHICLE_HUB', array[(select v from fx where k = 'gen')], 's', '/syn/shadow', '{"sections":[]}');
insert into fx select 'shadow_content', id from contents where canonical_path = '/syn/shadow';
select tests.force_status('contents', (select v from fx where k = 'shadow_content'), 'REVIEW_REQUIRED');
select is(
  tests.run_as('authenticated', (select v from fx where k = 'shadow_editor'), format(
    $$create temp table approvals (entity_type text, entity_id uuid, stage text,
                                   decision approval_decision, entity_hash text, created_at timestamptz);
      insert into approvals values ('content', %1$L, 'REVIEW_REQUIRED', 'APPROVE', %2$L, now());
      select transition('content', %1$L, 'APPROVED', 'HUMAN', %3$L)$$,
    (select v from fx where k = 'shadow_content'),
    content_hash((select v from fx where k = 'shadow_content')),
    (select v from fx where k = 'shadow_editor'))),
  'VALID_APPROVAL_NOT_FOUND',
  'EDITOR''s temp table `approvals` with a matching APPROVE is ignored; transition() reads public.approvals');
select is((select status::text from contents where id = (select v from fx where k = 'shadow_content')),
  'REVIEW_REQUIRED', 'content was not approved through the shadow table');

select * from finish();
rollback;
