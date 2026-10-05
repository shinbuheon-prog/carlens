-- P3-1 (0024): ads firewall at the DB level (D-98) and dealer channels as ads (D-101); withdrawn photos hidden.
begin;
select plan(14);

create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('editor', tests.create_user('EDITOR'));
insert into fx values ('gen', tests.make_generation());
insert into fx select 'brand', v.brand_id from vehicles v join generations g on g.vehicle_id = v.id where g.id = (select fx.v from fx where k = 'gen');

-- 1-3: page_scope allow-list
select lives_ok($$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko) values ('syn-hub', 'hub_footer', 'SYNTHETIC P', 'https://ad.example.invalid/a.png', 'https://ad.example.invalid/', 'SYNTHETIC 광고')$$, 'hub_footer is allowed');
select throws_ok($$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko) values ('syn-cmp', 'compare', 'SYNTHETIC P', 'https://ad.example.invalid/a.png', 'https://ad.example.invalid/', 'x')$$, '23514', null, 'compare is not an ad scope');
select throws_ok($$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko) values ('syn-rep', 'report', 'SYNTHETIC P', 'https://ad.example.invalid/a.png', 'https://ad.example.invalid/', 'x')$$, '23514', null, 'report is not an ad scope');
-- 4: label is fixed
select throws_ok($$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko, disclosure_label) values ('syn-x', 'partners', 'SYNTHETIC P', 'https://ad.example.invalid/a.png', 'https://ad.example.invalid/', 'x', '추천')$$, '23514', null, 'disclosure label is always 광고');
-- 5-6: not public until a person lists it; listed_at needs listed_by
select is((select count(*)::int from v_ad_slots where slot_key = 'syn-hub'), 0, 'unlisted slot is not public');
select throws_ok($$update ad_slots set listed_at = now() where slot_key = 'syn-hub'$$, '23514', null, 'listed_at needs listed_by');
update ad_slots set listed_at = now(), listed_by = (select v from fx where k = 'admin') where slot_key = 'syn-hub';
select is((select disclosure_label from v_ad_slots where slot_key = 'syn-hub'), '광고', 'listed slot is public with its label');

-- 8-11: dealer channels
insert into dealer_channels (brand_id, dealer_name, channel_url, contract_start, contract_end, listed_at, listed_by)
  values ((select v from fx where k = 'brand'), 'SYNTHETIC Dealer Now', 'https://dealer.example.invalid/now', current_date - 1, current_date + 30, now(), (select v from fx where k = 'admin')),
         ((select v from fx where k = 'brand'), 'SYNTHETIC Dealer Old', 'https://dealer.example.invalid/old', current_date - 60, current_date - 1, now(), (select v from fx where k = 'admin')),
         ((select v from fx where k = 'brand'), 'SYNTHETIC Dealer Hidden', 'https://dealer.example.invalid/hid', current_date - 1, current_date + 30, null, null);
select is((select count(*)::int from v_dealer_channels d join brands b on b.slug = d.brand_slug where b.id = (select v from fx where k = 'brand') and d.dealer_name like 'SYNTHETIC Dealer%'), 1, 'only listed channels inside their contract period are public');
select throws_ok($$insert into dealer_channels (brand_id, dealer_name, channel_url, contract_start, contract_end, disclosure_label) values ((select brand_id from dealer_channels limit 1), 'x', 'https://d.example.invalid', current_date, current_date, '제휴')$$, '23514', null, 'dealer label is always 광고');
select throws_ok($$insert into dealer_channels (brand_id, dealer_name, channel_url, contract_start, contract_end) values ((select brand_id from dealer_channels limit 1), 'x', 'http://d.example.invalid', current_date, current_date)$$, '23514', null, 'channel links are https');
select isnt(tests.run_as('anon', null, 'select 1 from dealer_channels limit 1'), 'OK', 'anon cannot read the table');

-- 12-13: RLS — editors read, only admins write
select isnt(tests.run_as('authenticated', (select v from fx where k = 'editor'), $$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko) values ('syn-ed', 'partners', 'p', 'https://a.example.invalid/x.png', 'https://a.example.invalid/', 'x')$$), 'OK', 'an editor cannot create ad slots');
select is(tests.run_as('authenticated', (select v from fx where k = 'admin'), $$insert into ad_slots (slot_key, page_scope, partner_name, creative_url, target_url, alt_ko) values ('syn-ad', 'partners', 'p', 'https://a.example.invalid/x.png', 'https://a.example.invalid/', 'x')$$), 'OK', 'an admin can');

-- 14: views granted, tables not
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name in ('dealer_channels', 'ad_slots', 'seed_runs')), 0, 'no anon grant on the tables');

select * from finish();
rollback;
