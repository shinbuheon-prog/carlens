-- 0029 (S15): v_browse_hub.kr_trims[] exposes specs_checked_at; null until a person checks the specs, then the check
-- moment; anon reads it like the rest of the view. Existing keys (specs, specs_source_url) behave as in 0023.
begin;
select plan(5);
create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('g', tests.make_generation()), ('t', gen_random_uuid());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g');
insert into trims (id, generation_id, market_code, name, active, verified_at) values ((select v from fx where k = 't'), (select v from fx where k = 'g'), 'KR', 'SYNTHETIC Checked', true, now());
insert into trim_price_history (trim_id, price, currency, valid_from) values ((select v from fx where k = 't'), 61000000, 'KRW', '2026-09-01');

select is((select x -> 'specs_checked_at' from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), 'null'::jsonb, 'no check yet: specs_checked_at is null');
update trims set specs = '{"length_mm": 4900, "power_ps": 190}', specs_source_url = 'https://example.invalid/spec', specs_checked_at = '2026-10-04T12:00:00+09:00' where id = (select v from fx where k = 't');
select is((select (x ->> 'specs_checked_at')::timestamptz from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), '2026-10-04T12:00:00+09:00'::timestamptz, 'checked: the check moment is in the view');
select is((select (x -> 'specs' ->> 'length_mm')::int from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), 4900, 'specs still public with the date');
select is(tests.value_as('anon', null, format($$select x ->> 'specs_checked_at' from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = %L$$, (select v from fx where k = 'g'))), (select x ->> 'specs_checked_at' from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), 'anon reads the same value');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'v_browse_hub'), 18, 'view columns unchanged (the date lives inside kr_trims)');
select * from finish();
rollback;
