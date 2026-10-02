-- 2C: votes view and public views (02 §4; 00 C-05, C-14, D-06). Release tests #6, #7.
begin;
select plan(14);

create temp table fx (k text primary key, v uuid);
insert into fx values ('gen', tests.make_generation());
create function pg_temp.f(p text) returns uuid language sql as $$ select v from fx where k = p $$;

-- review A: 3 POS claims on RIDE + 1 NEG on NVH
insert into fx values ('rev_a', tests.make_review(pg_temp.f('gen'), 'SYNTHETIC A', 'US'));
select tests.make_claim(pg_temp.f('rev_a'), 'OPINION', 'RIDE', 'POS') from generate_series(1, 3);
select tests.make_claim(pg_temp.f('rev_a'), 'OPINION', 'NVH', 'NEG');
-- review B: tie on RIDE (1 POS, 1 NEG) -> NEU; an unapproved NEG does not vote
insert into fx values ('rev_b', tests.make_review(pg_temp.f('gen'), 'SYNTHETIC B', 'US'));
select tests.make_claim(pg_temp.f('rev_b'), 'OPINION', 'RIDE', 'POS');
select tests.make_claim(pg_temp.f('rev_b'), 'OPINION', 'RIDE', 'NEG');
select tests.make_claim(pg_temp.f('rev_b'), 'OPINION', 'RIDE', 'NEG', p_approved => false);
-- review C: FACT claim only -> no vote
insert into fx values ('rev_c', tests.make_review(pg_temp.f('gen'), 'SYNTHETIC C', 'US'));
select tests.make_claim(pg_temp.f('rev_c'), 'FACT', 'POWERTRAIN');

select is((select count(*)::int from review_dimension_votes where review_id = pg_temp.f('rev_a') and dimension = 'RIDE'),
  1, '#6 three POS claims on one review/dimension -> one vote');
select is((select polarity::text from review_dimension_votes where review_id = pg_temp.f('rev_a') and dimension = 'RIDE'),
  'POS', 'majority polarity');
select is((select cardinality(claim_ids) from review_dimension_votes where review_id = pg_temp.f('rev_a') and dimension = 'RIDE'),
  3, 'vote carries all three claim_ids');
select is((select polarity::text from review_dimension_votes where review_id = pg_temp.f('rev_b') and dimension = 'RIDE'),
  'NEU', 'tie -> NEU (VOTE_RULE)');
select is((select count(*)::int from review_dimension_votes where review_id = pg_temp.f('rev_c')),
  0, 'FACT claims without polarity do not vote');
select ok((select applicability is null from review_dimension_votes where review_id = pg_temp.f('rev_a') and dimension = 'RIDE'),
  'no CONFIRMED mapping -> applicability NULL (excluded from KR_APPLICABLE, C-05)');

-- #7 applicability from the review trim's CONFIRMED mapping
insert into trims (generation_id, market_code, name) values (pg_temp.f('gen'), 'US', 'SYNTHETIC US view trim');
insert into fx select 'us_trim', id from trims where name = 'SYNTHETIC US view trim';
insert into fx values ('kr_trim', tests.make_kr_trim(pg_temp.f('gen')));
insert into fx values ('rev_d', tests.make_review(pg_temp.f('gen'), 'SYNTHETIC D', 'US', p_reviewed_trim => pg_temp.f('us_trim')));
select tests.make_claim(pg_temp.f('rev_d'), 'OPINION', 'RIDE', 'POS');
select tests.make_claim(pg_temp.f('rev_d'), 'OPINION', 'HANDLING', 'POS');
with m as (
  insert into trim_mappings (review_trim_id, kr_trim_id, equivalence, status)
  values (pg_temp.f('us_trim'), pg_temp.f('kr_trim'), 'DIFFERENT_POWERTRAIN', 'CONFIRMED') returning id)
insert into trim_mapping_dimensions (mapping_id, dimension, applicability)
select m.id, d, case when d = 'RIDE' then 'NOT_APPLICABLE'::dimension_applicability else 'APPLICABLE' end
from m, unnest(enum_range(null::claim_dimension)) d;
set constraints all immediate;

select is((select applicability::text from review_dimension_votes where review_id = pg_temp.f('rev_d') and dimension = 'RIDE'),
  'NOT_APPLICABLE', '#7 vote carries NOT_APPLICABLE from the mapping');
select is((select applicability::text from review_dimension_votes where review_id = pg_temp.f('rev_d') and dimension = 'HANDLING'),
  'APPLICABLE', 'other dimensions keep their own applicability');

-- D-06: round to 2 decimals (half away from zero), then grade
select is(disagreement_grade(0.6667), 'DISAGREEMENT', 'D-06: 2:1 split 0.6667 -> 0.67 -> DISAGREEMENT');
select is(disagreement_grade(0.3349), 'AGREEMENT', 'D-06: 0.3349 -> 0.33 -> AGREEMENT');
select is(disagreement_grade(0.3350), 'SOME_DISAGREEMENT', 'D-06: 0.3350 -> 0.34 -> SOME_DISAGREEMENT');
select is(disagreement_grade(0.6649), 'SOME_DISAGREEMENT', 'D-06: 0.6649 -> 0.66 -> SOME_DISAGREEMENT');

-- v_claim_public exposes no excerpt columns (05 §1)
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'v_claim_public'
     and column_name in ('original_excerpt', 'excerpt')),
  0, 'v_claim_public has no original_excerpt / excerpt column');

-- unpublished generations are not exposed
select is((select count(*)::int from v_claim_public where generation_id = pg_temp.f('gen')),
  0, 'claims of a generation without PUBLISHED content are not public');

select * from finish();
rollback;
