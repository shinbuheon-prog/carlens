-- P3-3 (0025): source link liveness (D-112) and the vehicle video view (F10).
begin;
select plan(15);

create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN')), ('editor', tests.create_user('EDITOR'));
insert into fx values ('gen', tests.make_generation());
update generations set listed_at = now(), listed_by = (select v from fx where k = 'admin') where id = (select v from fx where k = 'gen');

-- 1-3: URL format — only YouTube videos / channels, normalized on write
insert into vehicle_videos (generation_id, video_url, title, channel_name, source_country)
  values ((select v from fx where k = 'gen'), 'https://youtu.be/AAAAAAAAAAA?t=30', 'SYNTHETIC 영상', 'SYNTHETIC 채널', 'KR');
select is((select video_url from vehicle_videos where title = 'SYNTHETIC 영상'), 'https://www.youtube.com/watch?v=AAAAAAAAAAA', 'youtu.be link is normalized to watch?v=');
select throws_ok($$insert into vehicle_videos (generation_id, video_url, title, channel_name, source_country) values ((select v from fx where k = 'gen'), 'https://vimeo.com/12345', 'x', 'x', 'KR')$$, '23514', null, 'non-YouTube URL is rejected');
select throws_ok($$insert into vehicle_videos (generation_id, video_url, title, channel_name, source_country) values ((select v from fx where k = 'gen'), 'https://www.youtube.com/@syn_channel', 'x', 'x', 'US')$$, '23514', null, 'source_country is KR or INT');

-- 4-6: not public until checked and listed; listing needs a check
select is((select count(*)::int from v_vehicle_videos where title = 'SYNTHETIC 영상'), 0, 'an unlisted video is not public');
select throws_ok($$update vehicle_videos set listed_at = now() where title = 'SYNTHETIC 영상'$$, '23514', null, 'listing needs checked_at / checked_by');
update vehicle_videos set checked_at = now(), checked_by = (select v from fx where k = 'editor'), listed_at = now() where title = 'SYNTHETIC 영상';
select is(tests.value_as('anon', null, $$select video_url from v_vehicle_videos where title = 'SYNTHETIC 영상'$$), 'https://www.youtube.com/watch?v=AAAAAAAAAAA', 'a listed video is public to anon');

-- 7: an unlisted generation hides its videos
update generations set listed_at = null, listed_by = null where id = (select v from fx where k = 'gen');
select is((select count(*)::int from v_vehicle_videos where title = 'SYNTHETIC 영상'), 0, 'videos of an unlisted generation are not public');

-- 8-9: RLS — anon has no table access, editors read but do not write
select isnt(tests.run_as('anon', null, 'select 1 from vehicle_videos limit 1'), 'OK', 'anon cannot read vehicle_videos');
select tests.run_as('authenticated', (select v from fx where k = 'editor'), $$update vehicle_videos set title = 'SYNTHETIC 바뀜' where title = 'SYNTHETIC 영상'$$);
select is((select count(*)::int from vehicle_videos where title = 'SYNTHETIC 영상'), 1, 'an editor cannot change videos (RLS: no rows updated)');

-- 10-14: link status — latest result per URL, kinds limited, https only
insert into source_link_checks (run_id, url, kinds, outcome, method, http_status, checked_at) values
  (gen_random_uuid(), 'https://syn.example.invalid/price', array['PRICE'], 'OK', 'HEAD', 200, now() - interval '8 days'),
  (gen_random_uuid(), 'https://syn.example.invalid/price', array['PRICE'], 'FAILED', 'GET', 404, now());
select is((select link_status from v_source_link_status where url = 'https://syn.example.invalid/price'), 'FAILED', 'the newest check decides the status');
select is(tests.value_as('anon', null, $$select link_status from v_source_link_status where url = 'https://syn.example.invalid/price'$$), 'FAILED', 'anon reads the status view');
select throws_ok($$insert into source_link_checks (run_id, url, kinds, outcome, method) values (gen_random_uuid(), 'https://syn.example.invalid/x', array['PRICE'], 'BROKEN', 'HEAD')$$, '23514', null, 'outcome is OK, FAILED or UNVERIFIED');
select throws_ok($$insert into source_link_checks (run_id, url, kinds, outcome, method) values (gen_random_uuid(), 'https://syn.example.invalid/x', array['REVIEW'], 'OK', 'HEAD')$$, '23514', null, 'kinds are limited to price / specs / photo');
select throws_ok($$insert into source_link_checks (run_id, url, kinds, outcome, method) values (gen_random_uuid(), 'http://syn.example.invalid/x', array['PRICE'], 'OK', 'HEAD')$$, '23514', null, 'only https URLs are checked');

-- 15: views granted, tables not
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and table_name in ('vehicle_videos', 'source_link_checks')), 0, 'no anon grant on the tables');

select * from finish();
rollback;
