-- 0022 (D-92): a brand's test-drive link is https and carries the date a person checked it; the hub view exposes it.
begin;
select plan(4);
create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('g', tests.make_generation());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'g');

select throws_ok($$update brands set test_drive_url = 'http://example.invalid/td', test_drive_checked_at = now() where id = (select brand_id from vehicles where id = (select vehicle_id from generations where id = (select v from fx where k = 'g')))$$,
  '23514', null, 'test_drive_url must be https');
select throws_ok($$update brands set test_drive_url = 'https://example.invalid/td' where id = (select brand_id from vehicles where id = (select vehicle_id from generations where id = (select v from fx where k = 'g')))$$,
  '23514', null, 'test_drive_url needs test_drive_checked_at (a person opened it)');
update brands set test_drive_url = 'https://example.invalid/td', test_drive_checked_at = now()
  where id = (select brand_id from vehicles where id = (select vehicle_id from generations where id = (select v from fx where k = 'g')));
select is((select brand_test_drive_url from v_browse_hub where generation_id = (select v from fx where k = 'g')), 'https://example.invalid/td', 'v_browse_hub exposes the brand test-drive link');
select is(tests.run_as('anon', null, 'select brand_test_drive_url from v_browse_hub limit 1'), 'OK', 'anon reads it through the view');
select * from finish();
rollback;
