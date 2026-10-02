-- Session 8: event rate limit (D-18). SYNTHETIC hashes only.
begin;
select plan(7);

-- IP limit 3/min for the test
select is((select string_agg(tests.value_as('service_role', null, format($$select event_rate_check('synthetic-ip-1', 'synthetic-s-%s', 3, 300)$$, g)), ',')
           from generate_series(1, 4) g), 'OK,OK,OK,IP', 'the 4th event in a minute from one IP is refused');
select is(tests.value_as('service_role', null, $$select event_rate_check('synthetic-ip-2', 'synthetic-s-x', 3, 300)$$), 'OK', 'another IP is not affected');
-- session limit 2/hour across IPs
select is((select string_agg(tests.value_as('service_role', null, format($$select event_rate_check('synthetic-ip-s%s', 'synthetic-session-A', 60, 2)$$, g)), ',')
           from generate_series(1, 3) g), 'OK,OK,SESSION', 'the 3rd event in an hour from one session is refused');
select is((select hits from event_rate_hits where kind = 'IP' and key_hash = 'synthetic-ip-1'), 3, 'refused events are not counted');
-- old buckets are removed on the next write
insert into event_rate_hits (kind, key_hash, bucket, hits) values ('IP', 'synthetic-old', now() - interval '3 hours', 5);
select tests.value_as('service_role', null, $$select event_rate_check('synthetic-ip-3', 'synthetic-s-y', 60, 300)$$);
select is((select count(*)::int from event_rate_hits where key_hash = 'synthetic-old'), 0, 'rows older than 2 hours are deleted');
select matches(tests.run_as('anon', null, $$select event_rate_check('a', 'b', 1, 1)$$), 'permission denied', 'anon cannot call it');
select matches(tests.run_as('anon', null, 'select 1 from event_rate_hits'), 'permission denied', 'anon cannot read the hits');

select * from finish();
rollback;
