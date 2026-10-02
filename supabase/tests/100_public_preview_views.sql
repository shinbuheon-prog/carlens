-- Session 7: public views show PUBLISHED content only; preview views are service_role only (C-06). SYNTHETIC data.
begin;
select plan(12);

create temp table fx (k text primary key, id uuid);
create or replace function pg_temp.f(k text) returns uuid language sql as $$ select id from fx where fx.k = $1 $$;
insert into fx values ('gen', tests.make_generation());
insert into consensus_snapshots (generation_id, dimension, scope, as_of, review_count, pos, neu, neg, disagreement_index, algorithm_version, trim_split, source_ids, is_latest)
values (pg_temp.f('gen'), 'RIDE', 'GLOBAL', now(), 3, 2, 0, 1, 0.6667, 'gini_v1', '[{"trim_id":"x","pos":2,"neu":0,"neg":0}]', '{}', true);
with c as (
  insert into contents (page_type, generation_ids, slug, canonical_path, body, title)
  values ('VEHICLE_HUB', array[pg_temp.f('gen')], 'synthetic-100', '/cars/synthetic/100-' || tests.rand(), '{"sections":[]}', 'SYNTHETIC hub')
  returning id)
insert into fx select 'content', id from c;

-- not published yet
select is(tests.value_as('anon', null, format('select count(*) from v_published_contents where content_id = %L', pg_temp.f('content'))), '0', 'anon: a draft is not listed');
select is(tests.value_as('anon', null, format('select count(*) from v_consensus_latest where generation_id = %L', pg_temp.f('gen'))), '0', 'anon: no consensus for an unpublished generation');
select is(tests.value_as('service_role', null, format('select count(*) from v_consensus_latest_preview where generation_id = %L', pg_temp.f('gen'))), '1', 'service_role: preview view shows it');
select is(tests.value_as('service_role', null, format('select count(*) from v_vehicle_hub_preview where generation_id = %L', pg_temp.f('gen'))), '1', 'service_role: hub preview shows it');

-- preview views are closed to anon and authenticated
select matches(tests.run_as('anon', null, 'select 1 from v_consensus_latest_preview limit 1'), 'permission denied', 'anon cannot read v_consensus_latest_preview');
select matches(tests.run_as('anon', null, 'select 1 from v_claim_public_preview limit 1'), 'permission denied', 'anon cannot read v_claim_public_preview');
select matches(tests.run_as('authenticated', tests.create_user('EDITOR'), 'select 1 from v_vehicle_hub_preview limit 1'), 'permission denied', 'an editor cannot read v_vehicle_hub_preview');
select matches(tests.run_as('anon', null, 'select 1 from v_trim_deltas_preview limit 1'), 'permission denied', 'anon cannot read v_trim_deltas_preview');

-- published
select tests.force_status('contents', pg_temp.f('content'), 'PUBLISHED');
select is(tests.value_as('anon', null, format('select count(*) from v_published_contents where content_id = %L', pg_temp.f('content'))), '1', 'anon: the published content is listed');
select is(tests.value_as('anon', null, format('select count(*) from v_consensus_latest where generation_id = %L', pg_temp.f('gen'))), '1', 'anon: consensus visible once published');
select is(tests.value_as('anon', null, format($$select trim_split->0->>'pos' from v_consensus_latest where generation_id = %L$$, pg_temp.f('gen'))), '2', 'trim_split is exposed on v_consensus_latest');
select is(tests.value_as('anon', null, format('select generation_slugs[1] from v_published_contents where content_id = %L', pg_temp.f('content'))),
          (select slug from generations where id = pg_temp.f('gen')), 'generation slugs in order');

select * from finish();
rollback;
