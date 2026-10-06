-- G2-1 (0026): official price history is kept — a new row closes the previous one, a backfill gets its end date,
-- one row per (trim, valid_from), stored prices cannot change.
begin;
select plan(9);

create temp table fx (k text primary key, v uuid);
insert into fx values ('gen', tests.make_generation());
insert into trims (generation_id, market_code, name, active, verified_at) values ((select v from fx where k = 'gen'), 'KR', 'SYNTHETIC History', true, now());
insert into fx select 'trim', id from trims where name = 'SYNTHETIC History' and generation_id = (select v from fx where k = 'gen');
\set t '(select v from fx where k = ''trim'')'

insert into trim_price_history (trim_id, price, currency, valid_from) values (:t, 40000000, 'KRW', '2026-09-01');
insert into trim_price_history (trim_id, price, currency, valid_from) values (:t, 41500000, 'KRW', '2026-10-01');
-- 1-3: the newer row closes the older one the day before; one open row
select is((select valid_to from trim_price_history where trim_id = :t and valid_from = '2026-09-01'), '2026-09-30'::date, 'older row closed the day before the new one');
select is((select valid_to from trim_price_history where trim_id = :t and valid_from = '2026-10-01'), null::date, 'newest row stays open');
select is((select count(*)::int from trim_price_history where trim_id = :t and valid_to is null), 1, 'one current price per trim');

-- 4: a backfill (older valid_from) gets the day before the next row as its end
insert into trim_price_history (trim_id, price, currency, valid_from) values (:t, 39000000, 'KRW', '2026-08-01');
select is((select valid_to from trim_price_history where trim_id = :t and valid_from = '2026-08-01'), '2026-08-31'::date, 'backfilled row ends the day before the next row');

-- 5: one row per (trim, valid_from)
select throws_ok($$insert into trim_price_history (trim_id, price, currency, valid_from) values ((select v from fx where k = 'trim'), 1, 'KRW', '2026-10-01')$$, '23505', null, 'a second row for the same valid_from is rejected');

-- 6-8: stored prices are immutable; source / verified_at can still be filled
select throws_ok($$update trim_price_history set price = 1 where trim_id = (select v from fx where k = 'trim') and valid_from = '2026-10-01'$$, 'P0001', null, 'price of a stored row cannot change');
select throws_ok($$update trim_price_history set valid_from = '2026-10-02' where trim_id = (select v from fx where k = 'trim') and valid_from = '2026-10-01'$$, 'P0001', null, 'valid_from of a stored row cannot change');
select lives_ok($$update trim_price_history set verified_at = now() where trim_id = (select v from fx where k = 'trim') and valid_from = '2026-10-01'$$, 'verified_at can be filled in');

-- 9: the browse current price is the newest one only
select is((select count(*)::int from browse_current_prices where trim_id = :t), 1, 'browse shows one current price');

select * from finish();
rollback;
