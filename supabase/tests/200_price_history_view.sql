-- G2-2 (0027): v_price_history shows every price period of a listed generation's verified KR trims, nothing else.
begin;
select plan(4);

create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('gen', tests.make_generation());
insert into trims (generation_id, market_code, name, active, verified_at) values ((select v from fx where k = 'gen'), 'KR', 'SYNTHETIC View', true, now());
insert into fx select 'trim', id from trims where name = 'SYNTHETIC View' and generation_id = (select v from fx where k = 'gen');
insert into trim_price_history (trim_id, price, currency, valid_from) values ((select v from fx where k = 'trim'), 50000000, 'KRW', '2026-09-01'), ((select v from fx where k = 'trim'), 52000000, 'KRW', '2026-10-01');

select is((select count(*)::int from v_price_history where trim_id = (select v from fx where k = 'trim')), 0, 'unlisted generation: no history');
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'gen');
select is(tests.value_as('anon', null, $$select count(*)::text from v_price_history where trim_name = 'SYNTHETIC View'$$), '2', 'listed: both periods are public to anon');
select is((select valid_to from v_price_history where trim_id = (select v from fx where k = 'trim') and valid_from = '2026-09-01'), '2026-09-30'::date, 'the closed period carries its end date');
update trims set verified_at = null where id = (select v from fx where k = 'trim');
select is((select count(*)::int from v_price_history where trim_id = (select v from fx where k = 'trim')), 0, 'unverified trim: no history');

select * from finish();
rollback;
