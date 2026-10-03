-- S10 (0017): owner-rights views that are not v_* are closed to anon and authenticated (RLS does not apply to them).
-- Public reads go through the v_* views only (CLAUDE.md rule 6); *_preview views are service-role only.
begin;
select plan(4);

select is(
  (select count(*)::int from information_schema.role_table_grants g
     join information_schema.views v on v.table_schema = g.table_schema and v.table_name = g.table_name
    where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated')
      and (g.table_name !~ '^v_' or g.table_name ~ '_preview$')),
  0, 'no grant on internal or *_preview views to anon/authenticated');
select isnt(tests.run_as('authenticated', tests.create_auth_user(), 'select 1 from review_dimension_votes limit 1'), 'OK',
  'a signed-in user without a role cannot read review_dimension_votes');
select isnt(tests.run_as('authenticated', tests.create_user('EDITOR'), 'select 1 from review_dimension_votes limit 1'), 'OK',
  'an editor reads votes through the server (service role), not directly');
select is(tests.run_as('authenticated', tests.create_auth_user(), 'select 1 from v_consensus_latest limit 1'), 'OK',
  'public v_* views stay readable when signed in');

select * from finish();
rollback;
