-- Behaviour checks for lovable/optional_backend.sql (D-53). Run by check-optional-backend.mjs --exec
-- in a throwaway database, after optional_backend.sql. SYNTHETIC values only. Each check prints "ok - ...".
\set ON_ERROR_STOP 1
set client_min_messages = notice;

create function public._check_expect_error(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'not ok - % (no error)', label;
exception when others then
  if sqlerrm like 'not ok - %' then raise; end if;
  raise notice 'ok - % (%)', label, sqlstate;
end $$;
-- throwaway database only; anon runs it as the invoker
grant execute on function public._check_expect_error(text, text) to anon;

set role anon;

-- sign-ups: insert with consent only, nothing else
insert into public.notify_signups (email, consent) values ('synthetic-user' || chr(64) || 'synthetic.invalid', true);
do $$ begin raise notice 'ok - anon inserts a sign-up with consent = true'; end $$;
select public._check_expect_error($q$insert into public.notify_signups (email, consent) values ('synthetic-2' || chr(64) || 'synthetic.invalid', false)$q$, 'anon insert with consent = false is rejected');
select public._check_expect_error($q$select email from public.notify_signups$q$, 'anon cannot SELECT notify_signups');
select public._check_expect_error($q$update public.notify_signups set consent = true$q$, 'anon cannot UPDATE notify_signups');
select public._check_expect_error($q$delete from public.notify_signups$q$, 'anon cannot DELETE notify_signups');

-- counters: RPC only, +1/-1, never negative
select public._check_expect_error($q$update public.interest_counts set count = 99$q$, 'anon cannot UPDATE interest_counts directly');
select public._check_expect_error($q$select * from public.interest_counts$q$, 'anon cannot SELECT interest_counts directly');
do $$
declare v integer;
begin
  v := public.bump_interest('bmw-x5', 1);
  if v <> 1 then raise exception 'not ok - +1 gave %', v; end if;
  v := public.bump_interest('bmw-x5', -1);
  if v <> 0 then raise exception 'not ok - -1 gave %', v; end if;
  v := public.bump_interest('bmw-x5', -1);
  if v <> 0 then raise exception 'not ok - count went below 0 (%)', v; end if;
  raise notice 'ok - bump_interest +1/-1 and never below 0';
end $$;
select public._check_expect_error($q$select public.bump_interest('bmw-x5', 2)$q$, 'bump_interest rejects a delta other than 1/-1');
select public._check_expect_error($q$select public.bump_interest('not-a-car', 1)$q$, 'bump_interest rejects an unknown slug');
do $$
declare n integer;
begin
  select count(*) into n from public.get_interest_counts();
  if n <> 8 then raise exception 'not ok - get_interest_counts returned % rows', n; end if;
  raise notice 'ok - get_interest_counts returns the coming_soon rows';
end $$;

reset role;

do $$
declare cols text;
begin
  select string_agg(a, ',' order by o) into cols
    from unnest((select proargnames from pg_proc where proname = 'get_interest_counts'), (select proargmodes::text[] from pg_proc where proname = 'get_interest_counts')) with ordinality as t(a, m, o)
   where m = 't';
  if cols <> 'car_slug,count' then raise exception 'not ok - get_interest_counts columns are %', cols; end if;
  raise notice 'ok - get_interest_counts returns only car_slug, count';
  if exists (select 1 from pg_policies where tablename = 'notify_signups' and cmd <> 'INSERT') then
    raise exception 'not ok - notify_signups has a non-INSERT policy';
  end if;
  if has_table_privilege('anon', 'public.notify_signups', 'SELECT') or has_column_privilege('anon', 'public.notify_signups', 'email', 'SELECT') then
    raise exception 'not ok - anon can SELECT notify_signups';
  end if;
  raise notice 'ok - no policy or privilege lets anon read emails';
  if exists (select 1 from pg_class where relname in ('interest_counts', 'notify_signups') and not relrowsecurity) then
    raise exception 'not ok - RLS is off';
  end if;
  raise notice 'ok - RLS enabled on both tables';
end $$;
