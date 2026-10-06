-- G1-5a (0028, D-117): v_public_sources shows rights-confirmed review sources whose link passed the liveness check,
-- with the D-117 columns only; RESTRICTED, NEW, broken-link and never-checked sources stay out.
begin;
select plan(9);

create temp table fx (k text primary key, v uuid);
insert into fx values ('gen', tests.make_generation()), ('admin', tests.create_user('ADMIN'));
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'gen');

-- sources start NEW (DB rule); a person moves them on — here forced for the fixture
insert into sources (source_type, canonical_url, url_hash, ingestion_method, rights_status, publisher, country_code, title, published_at, metadata) values
  ('ARTICLE', 'https://pub.example.invalid/ok', 'syn-ps-ok', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC OK', 'US', 'SYNTHETIC ok', '2026-01-02', jsonb_build_object('generation_slug', (select slug from generations where id = (select v from fx where k = 'gen')))),
  ('ARTICLE', 'https://pub.example.invalid/restricted', 'syn-ps-r', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC R', 'US', 'r', null, null),
  ('ARTICLE', 'https://pub.example.invalid/new', 'syn-ps-n', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC N', 'US', 'n', null, null),
  ('ARTICLE', 'https://pub.example.invalid/broken', 'syn-ps-b', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC B', 'US', 'b', null, null),
  ('ARTICLE', 'https://pub.example.invalid/unchecked', 'syn-ps-u', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC U', 'US', 'u', null, null),
  ('ARTICLE', 'https://pub.example.invalid/blocked', 'syn-ps-v', 'ARTICLE', 'UNKNOWN', 'SYNTHETIC V', 'KR', 'v', null, null);
update sources set rights_status = 'LINK_ONLY' where url_hash in ('syn-ps-ok', 'syn-ps-b', 'syn-ps-u', 'syn-ps-v');
update sources set rights_status = 'RESTRICTED' where url_hash = 'syn-ps-r';
select tests.force_status('sources', id, 'RIGHTS_CHECK') from sources where url_hash in ('syn-ps-ok', 'syn-ps-r', 'syn-ps-b', 'syn-ps-u', 'syn-ps-v');
insert into source_link_checks (run_id, url, kinds, outcome, method) values
  (gen_random_uuid(), 'https://pub.example.invalid/ok', array['REVIEW_SOURCE'], 'OK', 'HEAD'),
  (gen_random_uuid(), 'https://pub.example.invalid/restricted', array['REVIEW_SOURCE'], 'OK', 'HEAD'),
  (gen_random_uuid(), 'https://pub.example.invalid/new', array['REVIEW_SOURCE'], 'OK', 'HEAD'),
  (gen_random_uuid(), 'https://pub.example.invalid/broken', array['REVIEW_SOURCE'], 'FAILED', 'GET'),
  (gen_random_uuid(), 'https://pub.example.invalid/blocked', array['REVIEW_SOURCE'], 'UNVERIFIED', 'GET');

select is(tests.value_as('anon', null, $$select count(*)::text from v_public_sources where url like 'https://pub.example.invalid/%'$$), '2', 'anon sees the OK and the UNVERIFIED (bot-blocked) source only');
select is((select generation_slug from v_public_sources where url = 'https://pub.example.invalid/ok'), (select slug from generations where id = (select v from fx where k = 'gen')), 'related generation shown when listed');
select is((select count(*)::int from v_public_sources where url = 'https://pub.example.invalid/restricted'), 0, 'RESTRICTED never public');
select is((select count(*)::int from v_public_sources where url = 'https://pub.example.invalid/new'), 0, 'NEW (rights not confirmed) never public');
select is((select count(*)::int from v_public_sources where url = 'https://pub.example.invalid/broken'), 0, 'a FAILED link is not public');
select is((select count(*)::int from v_public_sources where url = 'https://pub.example.invalid/unchecked'), 0, 'a never-checked link is not public');
select is((select array_agg(column_name::text order by ordinal_position) from information_schema.columns where table_name = 'v_public_sources'),
  array['publisher', 'title', 'country_code', 'published_on', 'url', 'generation_slug'], 'D-117 columns only (no checker, no status)');
update sources set rights_status = 'RESTRICTED' where url_hash = 'syn-ps-ok';
select is((select count(*)::int from v_public_sources where url = 'https://pub.example.invalid/ok'), 0, 'switching to RESTRICTED removes it at once');
select throws_ok($$insert into source_link_checks (run_id, url, kinds, outcome, method) values (gen_random_uuid(), 'https://x.example.invalid', array['NOPE'], 'OK', 'HEAD')$$, '23514', null, 'kinds still limited (REVIEW_SOURCE added)');

select * from finish();
rollback;
