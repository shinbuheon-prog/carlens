-- S11 (0018): browse catalog. Public views show listed generations only; photos only when human_checked by a signed-in
-- editor (D-83); the garage is closed to anon and authenticated (D-85); Discovery event names exist (02 §3.4).
begin;
select plan(16);

create temp table fx (k text primary key, v uuid);
insert into fx values ('editor', tests.create_user('EDITOR')), ('admin', tests.create_user('ADMIN'));
insert into fx values ('g_listed', tests.make_generation()), ('g_hidden', tests.make_generation());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g_listed');

-- a verified KR trim with an open price row on each generation
insert into fx select 't_' || k, gen_random_uuid() from fx where k like 'g_%';
insert into trims (id, generation_id, market_code, name, active, verified_at)
  select (select v from fx where k = 't_' || f.k), f.v, 'KR', 'SYNTHETIC KR Trim', true, now() from fx f where f.k like 'g_%';
insert into trim_price_history (trim_id, price, currency, valid_from)
  select v, 50000000, 'KRW', '2026-09-01' from fx where k like 't_g_%';

-- 1-3: tier column, listed_by pairing
select is((select tier from vehicles v join generations g on g.vehicle_id = v.id where g.id = (select v from fx where k = 'g_listed')), 'TIER_B', 'vehicles.tier defaults to TIER_B');
select throws_ok($$update vehicles set tier = 'TIER_C' where id = (select vehicle_id from generations where id = (select v from fx where k = 'g_listed'))$$,
  '23514', null, 'tier is TIER_A or TIER_B only');
select throws_ok($$update generations set listed_at = now() where id = (select v from fx where k = 'g_hidden')$$,
  '23514', null, 'listed_at needs listed_by (a person lists a generation)');

-- 4-5: cards show listed generations only, with the current verified price
select is((select count(*)::int from v_discover_cards where generation_id = (select v from fx where k = 'g_hidden')), 0, 'unlisted generation has no card');
select is((select start_price::bigint from v_discover_cards where generation_id = (select v from fx where k = 'g_listed')), 50000000::bigint, 'card start_price = current verified KR price');

-- 6-9: photos — the service role cannot mark a photo checked; an editor can, as themselves; only checked photos are public
insert into vehicle_images (id, generation_id, image_url, source_page_url, license, retrieved_at)
  values (gen_random_uuid(), (select v from fx where k = 'g_listed'), 'https://upload.wikimedia.org/synthetic.jpg',
          'https://commons.wikimedia.org/wiki/File:SYNTHETIC.jpg', 'CC BY-SA 4.0', '2026-10-03');
select is((select count(*)::int from v_vehicle_images where generation_slug = (select slug from generations where id = (select v from fx where k = 'g_listed'))), 0, 'unchecked photo is not public');
select throws_ok(format($$update vehicle_images set human_checked = true, checked_by = %L, checked_at = now() where generation_id = %L$$,
  (select v from fx where k = 'editor'), (select v from fx where k = 'g_listed')),
  'P0001', null, 'service role cannot set human_checked (no signed-in editor)');
select is(tests.run_as('authenticated', (select v from fx where k = 'editor'),
  format($$update vehicle_images set human_checked = true, checked_by = %L, checked_at = now() where generation_id = %L$$,
    (select v from fx where k = 'editor'), (select v from fx where k = 'g_listed'))), 'OK', 'editor marks the photo checked as themselves');
select is((select count(*)::int from v_vehicle_images where generation_slug = (select slug from generations where id = (select v from fx where k = 'g_listed'))), 1, 'checked photo is public');

-- 10: an editor cannot check a photo in someone else's name
insert into vehicle_images (generation_id, image_url, source_page_url, license, retrieved_at)
  values ((select v from fx where k = 'g_listed'), 'https://upload.wikimedia.org/synthetic2.jpg', 'https://commons.wikimedia.org/wiki/File:SYNTHETIC2.jpg', 'CC0', '2026-10-03');
select isnt(tests.run_as('authenticated', (select v from fx where k = 'editor'),
  format($$update vehicle_images set human_checked = true, checked_by = %L, checked_at = now() where image_url like '%%synthetic2%%'$$,
    (select v from fx where k = 'admin'))), 'OK', 'checked_by must be the signed-in editor');

-- 11-12: next car edges show only listed targets
insert into discovery_edges (from_generation_id, to_generation_id, edge_type)
  values ((select v from fx where k = 'g_listed'), (select v from fx where k = 'g_hidden'), 'SAME_SEGMENT');
select is((select count(*)::int from v_discovery_next where from_generation_slug = (select slug from generations where id = (select v from fx where k = 'g_listed'))), 0, 'edge to an unlisted generation is hidden');
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g_hidden');
select is((select count(*)::int from v_discovery_next where from_generation_slug = (select slug from generations where id = (select v from fx where k = 'g_listed'))), 1, 'edge appears once both are listed');

-- 13-15: garage and base tables closed; public views open
select isnt(tests.run_as('anon', null, 'select 1 from garage_items limit 1'), 'OK', 'anon cannot read garage_items');
select isnt(tests.run_as('authenticated', (select v from fx where k = 'editor'), 'select 1 from garage_items limit 1'), 'OK', 'authenticated cannot read garage_items');
select is(tests.run_as('anon', null, 'select 1 from v_discover_cards, v_vehicle_images, v_discovery_next limit 1'), 'OK', 'anon reads the browse views');

-- 16: Discovery events exist
select ok((select array['DISCOVER_VIEW','CARD_IMPRESSION','VEHICLE_OPEN','SAVE','UNSAVE','NEXT_CAR_CLICK','GARAGE_VIEW','GARAGE_COMPARE_START']::text[]
           <@ array(select unnest(enum_range(null::event_name))::text)), 'event_name has the Discovery events');

select * from finish();
rollback;
