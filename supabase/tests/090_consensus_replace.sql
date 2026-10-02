-- Session 6: replace_consensus_snapshots stores computed rows atomically and keeps one latest row per
-- (generation, dimension, scope). SYNTHETIC data only.
begin;
select plan(9);

insert into brands (id, name, slug) values ('00000000-0000-4000-8000-0000000c0001', 'SYNTHETIC Brand', 'synthetic-brand-090');
insert into vehicles (id, brand_id, model_name, slug) values ('00000000-0000-4000-8000-0000000c0002', '00000000-0000-4000-8000-0000000c0001', 'SYNTHETIC Model', 'synthetic-model-090');
insert into generations (id, vehicle_id, code, slug) values ('00000000-0000-4000-8000-0000000c0003', '00000000-0000-4000-8000-0000000c0002', 'SX1', 'synthetic-sx1-090');

select is(
  tests.run_as('service_role', null, $$select replace_consensus_snapshots('00000000-0000-4000-8000-0000000c0003', '2026-10-01T00:00:00Z',
    '[{"generation_id":"00000000-0000-4000-8000-0000000c0003","dimension":"RIDE","scope":"GLOBAL","review_count":3,"pos":2,"neu":0,"neg":1,"disagreement_index":0.6667,"algorithm_version":"gini_v1","trim_split":null,"source_ids":["00000000-0000-4000-8000-0000000c0009"]},
      {"generation_id":"00000000-0000-4000-8000-0000000c0003","dimension":"RIDE","scope":"KR_APPLICABLE","review_count":0,"pos":0,"neu":0,"neg":0,"disagreement_index":null,"algorithm_version":"gini_v1","trim_split":null,"source_ids":[]}]')$$),
  'OK', 'service_role stores rows');
select is((select count(*)::int from consensus_snapshots where generation_id = '00000000-0000-4000-8000-0000000c0003' and is_latest), 2, 'two latest rows');
select is((select disagreement_index from consensus_snapshots where generation_id = '00000000-0000-4000-8000-0000000c0003' and scope = 'GLOBAL'), 0.6667::numeric, 'index stored');
select is((select disagreement_grade(disagreement_index) from consensus_snapshots where generation_id = '00000000-0000-4000-8000-0000000c0003' and scope = 'GLOBAL'), 'DISAGREEMENT', 'grade from the stored index');

select is(
  tests.run_as('service_role', null, $$select replace_consensus_snapshots('00000000-0000-4000-8000-0000000c0003', '2026-10-02T00:00:00Z',
    '[{"generation_id":"00000000-0000-4000-8000-0000000c0003","dimension":"RIDE","scope":"GLOBAL","review_count":4,"pos":3,"neu":0,"neg":1,"disagreement_index":0.5625,"algorithm_version":"gini_v1","trim_split":null,"source_ids":[]}]')$$),
  'OK', 'second run replaces');
select is((select count(*)::int from consensus_snapshots where generation_id = '00000000-0000-4000-8000-0000000c0003' and is_latest), 1, 'only the new rows are latest');
select is((select count(*)::int from consensus_snapshots where generation_id = '00000000-0000-4000-8000-0000000c0003'), 3, 'history kept');

select matches(
  tests.run_as('authenticated', '00000000-0000-4000-8000-00000000dead', $$select replace_consensus_snapshots('00000000-0000-4000-8000-0000000c0003', now(), '[]')$$),
  'permission denied', 'authenticated users cannot call it');
select is(
  tests.run_as('service_role', null, $$select replace_consensus_snapshots('00000000-0000-4000-8000-0000000c0003', now(),
    '[{"generation_id":"00000000-0000-4000-8000-0000000c0099","dimension":"RIDE","scope":"GLOBAL","review_count":1,"pos":1,"neu":0,"neg":0,"disagreement_index":0,"algorithm_version":"gini_v1","source_ids":[]}]')$$),
  'VALIDATION_FAILED', 'rows of another generation are refused');

select * from finish();
rollback;
