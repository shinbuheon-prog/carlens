-- 2A: enums, constraints, triggers (02 §2, §3; 00 D-07, D-24).
begin;
select plan(17);

select is(
  (select count(*)::int from pg_type t join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = 'public' and t.typtype = 'e'),
  21, '21 enum types (02 §2)');

select is(
  (select count(*)::int from unnest(enum_range(null::claim_dimension))), 14,
  'claim_dimension has 14 values');

-- claims
create temp table fx as
select tests.make_review(tests.make_generation(), 'SYNTHETIC Pub', 'US') as review_id;

select throws_ok(
  format($$insert into claims (review_id, dimension, claim_type, paraphrase_ko)
           values (%L, 'RIDE', 'OPINION', 'x')$$, (select review_id from fx)),
  null, 'VALIDATION_FAILED', 'OPINION claim requires polarity');

select throws_ok(
  format($$insert into claims (review_id, dimension, claim_type, paraphrase_ko)
           values (%L, 'RIDE', 'COMPARISON', 'x')$$, (select review_id from fx)),
  null, 'VALIDATION_FAILED', 'COMPARISON claim requires polarity');

select lives_ok(
  format($$insert into claims (review_id, dimension, claim_type, paraphrase_ko)
           values (%L, 'POWERTRAIN', 'FACT', 'x')$$, (select review_id from fx)),
  'FACT claim may have no polarity');

select throws_ok(
  format($$insert into claims (review_id, dimension, polarity, claim_type, paraphrase_ko, original_excerpt)
           values (%L, 'RIDE', 'POS', 'OPINION', 'x', repeat('a', 201))$$, (select review_id from fx)),
  '23514', null, 'original_excerpt > 200 chars rejected');

select throws_ok(
  format($$insert into claims (review_id, dimension, polarity, intensity, claim_type, paraphrase_ko)
           values (%L, 'RIDE', 'POS', 4, 'OPINION', 'x')$$, (select review_id from fx)),
  '23514', null, 'intensity outside 1..3 rejected');

select throws_ok(
  format($$insert into claim_evidence (claim_id, source_id, locator_type, locator_value, excerpt)
           select %L, r.source_id, 'PARAGRAPH', '1', repeat('a', 201) from reviews r where r.id = %L$$,
         tests.make_claim((select review_id from fx)), (select review_id from fx)),
  '23514', null, 'claim_evidence.excerpt > 200 chars rejected');

-- sources
select throws_ok(
  $$insert into sources (source_type, canonical_url, url_hash, ingestion_method)
    values ('ARTICLE', 'https://synthetic-fixture.invalid/a', 'dup-hash', 'MANUAL_TEXT'),
           ('ARTICLE', 'https://synthetic-fixture.invalid/b', 'dup-hash', 'MANUAL_TEXT')$$,
  '23505', null, 'duplicate url_hash rejected');

-- D-07 text status CHECKs
select throws_ok(
  $$insert into vehicles (model_name, slug, status) values ('SYNTHETIC', 'syn-x', 'INACTIVE')$$,
  '23514', null, 'vehicles.status outside {ACTIVE} rejected');
create temp table gen_fx as select tests.make_generation() as id;
select is((select g.status from generations g join gen_fx using (id)), 'ACTIVE',
  'generations.status defaults to ACTIVE');
select throws_ok(
  $$insert into publications (channel, status) values ('WEB', 'DRAFT')$$,
  '23514', null, 'publications.status outside {SCHEDULED, PUBLISHED, FAILED} rejected');
select throws_ok(
  $$insert into workflow_runs (job_type, actor_type, status) values ('TRANSITION', 'SYSTEM', 'RUNNING')$$,
  '23514', null, 'workflow_runs.status outside D-07 set rejected');

-- assets OWN only (05 §1)
select throws_ok(
  $$insert into assets (rights_status) values ('LICENSED')$$,
  '23514', null, 'assets.rights_status must be OWN');

-- contents generation_ids cardinality (02 §3.3)
select throws_ok(
  $$insert into contents (page_type, generation_ids, slug, canonical_path, body)
    values ('COMPARE', array[gen_random_uuid()], 's', '/syn/compare-one', '{"sections":[]}')$$,
  '23514', null, 'COMPARE content needs exactly 2 generations');

-- consensus_snapshots: one is_latest per generation × dimension × scope
select throws_ok(
  format($$insert into consensus_snapshots (generation_id, dimension, scope, as_of, review_count,
             pos, neu, neg, algorithm_version, is_latest)
           values (%1$L, 'RIDE', 'GLOBAL', now(), 3, 1, 1, 1, 'syn', true),
                  (%1$L, 'RIDE', 'GLOBAL', now() + interval '1 second', 3, 1, 1, 1, 'syn', true)$$,
         tests.make_generation()),
  '23505', null, 'only one is_latest snapshot per generation/dimension/scope');

-- status guard: rows start in their initial state (G2)
select throws_ok(
  format($$insert into claims (review_id, dimension, polarity, claim_type, paraphrase_ko, status)
           values (%L, 'RIDE', 'POS', 'OPINION', 'x', 'APPROVED')$$, (select review_id from fx)),
  null, 'TRANSITION_NOT_ALLOWED', 'cannot insert a claim directly as APPROVED');

select * from finish();
rollback;
