-- 0023: specs need a source; a photo marked for blurring is public only once its blurred copy exists (D-91, D-93).
begin;
select plan(6);
create temp table fx (k text primary key, v uuid);
insert into fx values ('editor', tests.create_user('EDITOR')), ('admin', tests.create_user('ADMIN')), ('g', tests.make_generation()), ('t', gen_random_uuid());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g');
insert into trims (id, generation_id, market_code, name, active, verified_at) values ((select v from fx where k = 't'), (select v from fx where k = 'g'), 'KR', 'SYNTHETIC Spec', true, now());
insert into trim_price_history (trim_id, price, currency, valid_from) values ((select v from fx where k = 't'), 50000000, 'KRW', '2026-09-01');

select throws_ok($$update trims set specs = '{"power_ps": 200}', specs_checked_at = now() where id = (select v from fx where k = 't')$$, '23514', null, 'checked specs need a source URL');
update trims set specs = '{"power_ps": 200}' where id = (select v from fx where k = 't');
select is((select x -> 'specs' from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), 'null'::jsonb, 'unchecked specs are not public');
update trims set specs_source_url = 'https://example.invalid/spec', specs_checked_at = now() where id = (select v from fx where k = 't');
select is((select (x -> 'specs' ->> 'power_ps')::int from v_browse_hub h, jsonb_array_elements(h.kr_trims) x where h.generation_id = (select v from fx where k = 'g')), 200, 'checked specs with a source are public');

insert into vehicle_images (id, generation_id, image_url, source_page_url, license, retrieved_at, blur_regions)
  values (gen_random_uuid(), (select v from fx where k = 'g'), 'https://upload.wikimedia.org/syn.jpg', 'https://commons.wikimedia.org/wiki/File:SYN.jpg', 'CC0', '2026-10-04', '[{"x":0.4,"y":0.7,"w":0.2,"h":0.08}]');
select is(tests.run_as('authenticated', (select v from fx where k = 'editor'),
  format($$update vehicle_images set human_checked = true, checked_by = %L, checked_at = now() where generation_id = %L$$, (select v from fx where k = 'editor'), (select v from fx where k = 'g'))), 'OK', 'editor checks the photo');
select is((select count(*)::int from v_vehicle_images where generation_slug = (select slug from generations where id = (select v from fx where k = 'g'))), 0, 'checked but not yet blurred: not public');
update vehicle_images set storage_path = 'vehicle-images/syn/blurred-1600.jpg' where generation_id = (select v from fx where k = 'g');
select is((select count(*)::int from v_vehicle_images where generation_slug = (select slug from generations where id = (select v from fx where k = 'g'))), 1, 'public once the blurred copy exists');
select * from finish();
rollback;
