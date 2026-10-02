-- 2B: static seeds (M7) — counts match supabase/seed/*.csv. Value parity with the
-- CSV files and config/publish-gates.ts is checked by tests/config-parity.test.ts.
begin;
select plan(6);

select is((select count(*)::int from state_transitions), 34, 'state_transitions has 34 rows');
select is((select count(*)::int from state_transitions where entity_type = 'source'), 7, 'source transitions: 7');
select is((select count(*)::int from state_transitions where entity_type = 'review'), 5, 'review transitions: 5');
select is((select count(*)::int from state_transitions where entity_type = 'claim'), 3, 'claim transitions: 3');
select is((select count(*)::int from app_config), 9, 'app_config has 9 keys');
select set_eq('select code::text from markets', array['KR', 'US', 'UK', 'DE'], 'markets KR/US/UK/DE');

select * from finish();
rollback;
