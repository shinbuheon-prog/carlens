-- 0020 (D-90): an official price without a VAT statement is NOT_STATED; browse views carry it (labelled on the page),
-- review-intelligence hub views never use it.
begin;
select plan(7);

create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('g', tests.make_generation()), ('t_in', gen_random_uuid()), ('t_ns', gen_random_uuid());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g');
insert into trims (id, generation_id, market_code, name, active, verified_at) values
  ((select v from fx where k = 't_in'), (select v from fx where k = 'g'), 'KR', 'SYNTHETIC KR VAT stated', true, now()),
  ((select v from fx where k = 't_ns'), (select v from fx where k = 'g'), 'KR', 'SYNTHETIC KR VAT not stated', true, now());
insert into trim_price_history (trim_id, price, currency, valid_from) values ((select v from fx where k = 't_in'), 60000000, 'KRW', '2026-09-01');
insert into trim_price_history (trim_id, price, currency, valid_from, vat_status) values ((select v from fx where k = 't_ns'), 70000000, 'KRW', '2026-10-01', 'NOT_STATED');

select is((select vat_status from trim_price_history where trim_id = (select v from fx where k = 't_in')), 'INCLUDED_STATED', 'default is INCLUDED_STATED (D-35 rows)');
select throws_ok($$insert into trim_price_history (trim_id, price, currency, valid_from, vat_status) values ((select v from fx where k = 't_in'), 1, 'KRW', '2026-10-01', 'INCLUDED_GUESSED')$$,
  '23514', null, 'vat_status is INCLUDED_STATED or NOT_STATED only');
select is((select top_price::bigint from v_discover_cards where generation_id = (select v from fx where k = 'g')), 70000000::bigint, 'browse card includes the NOT_STATED price');
select ok((select prices_vat_not_stated from v_discover_cards where generation_id = (select v from fx where k = 'g')), 'browse card flags prices_vat_not_stated');
select is((select x ->> 'vat_status' from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g') and x ->> 'name' = 'SYNTHETIC KR VAT not stated'),
  'NOT_STATED', 'v_browse_hub trims carry vat_status');
select is((select x -> 'price' from v_vehicle_hub_preview h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g') and x ->> 'name' = 'SYNTHETIC KR VAT not stated'),
  'null'::jsonb, 'review-intelligence hub does not use a NOT_STATED price');
select is((select (x ->> 'price')::numeric::bigint from v_vehicle_hub_preview h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g') and x ->> 'name' = 'SYNTHETIC KR VAT stated'),
  60000000::bigint, 'review-intelligence hub keeps the VAT-stated price');

select * from finish();
rollback;
