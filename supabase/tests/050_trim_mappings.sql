-- 2A: trim mappings (02 §3.1, 00 C-14).
begin;
select plan(4);

create temp table fx (k text primary key, v uuid);
insert into fx values ('gen', tests.make_generation());
create function pg_temp.f(p text) returns uuid language sql as $$ select v from fx where k = p $$;

create function pg_temp.us_trim() returns uuid language sql as $$
  insert into trims (generation_id, market_code, name)
  values (pg_temp.f('gen'), 'US', 'SYNTHETIC US trim ' || tests.rand())
  returning id
$$;
insert into fx values ('us_a', pg_temp.us_trim()), ('us_b', pg_temp.us_trim()), ('us_c', pg_temp.us_trim()),
                      ('kr1', tests.make_kr_trim(pg_temp.f('gen'))), ('kr2', tests.make_kr_trim(pg_temp.f('gen')));

-- a CONFIRMED mapping with all 14 dimension rows
create function pg_temp.confirm(p_review_trim uuid, p_kr uuid) returns void language plpgsql as $$
declare m uuid;
begin
  insert into trim_mappings (review_trim_id, kr_trim_id, equivalence, status)
  values (p_review_trim, p_kr, 'CLOSE', 'CONFIRMED') returning id into m;
  insert into trim_mapping_dimensions (mapping_id, dimension, applicability)
  select m, d, 'APPLICABLE' from unnest(enum_range(null::claim_dimension)) d;
end $$;

select lives_ok(
  format('select pg_temp.confirm(%L, %L); set constraints all immediate', pg_temp.f('us_a'), pg_temp.f('kr1')),
  'CONFIRMED mapping with 14 dimension rows is accepted');

select throws_ok(
  format('select pg_temp.confirm(%L, %L)', pg_temp.f('us_a'), pg_temp.f('kr2')),
  '23505', null, 'C-14: a second CONFIRMED mapping for the same review trim is rejected');

select throws_ok(
  format($$insert into trim_mappings (review_trim_id, kr_trim_id, equivalence, status)
           values (%L, %L, 'CLOSE', 'CONFIRMED'); set constraints all immediate$$,
         pg_temp.f('us_b'), pg_temp.f('kr1')),
  null, 'VALIDATION_FAILED', 'CONFIRMED mapping without 14 dimension rows is rejected');

select lives_ok(
  format($$insert into trim_mappings (review_trim_id, kr_trim_id, equivalence)
           values (%1$L, %2$L, 'CLOSE'), (%1$L, %3$L, 'SAME'); set constraints all immediate$$,
         pg_temp.f('us_c'), pg_temp.f('kr1'), pg_temp.f('kr2')),
  'several PROPOSED candidates per review trim are allowed');

select * from finish();
rollback;
