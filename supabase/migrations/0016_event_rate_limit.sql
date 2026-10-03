-- M16 (Session 8): event rate limit store (00 RATE_LIMIT_STORE D-18, EVENT_RATE_LIMIT).
-- Only hashes are stored: sha256 of (daily salt + IP) and of the session id, per minute bucket. No raw IP, no link to
-- analytics_events. Rows older than 2 hours are removed on every write. service_role only (RLS on, no policies).

create table event_rate_hits (
  kind text not null check (kind in ('IP', 'SESSION')),
  key_hash text not null,
  bucket timestamptz not null,
  hits int not null default 0,
  primary key (kind, key_hash, bucket)
);
alter table event_rate_hits enable row level security;
revoke all on event_rate_hits from public, anon, authenticated;

-- Counts one event for the IP (per-minute limit) and the session (per-hour limit) and returns
-- 'OK', 'IP' or 'SESSION' (the limit that is already used up; that event is not counted).
create or replace function event_rate_check(
  p_ip_hash text,
  p_session_hash text,
  p_ip_per_minute int,
  p_session_per_hour int
) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_ip int;
  v_session int;
begin
  delete from event_rate_hits where bucket < now() - interval '2 hours';
  select coalesce(sum(hits), 0) into v_ip from event_rate_hits where kind = 'IP' and key_hash = p_ip_hash and bucket = v_minute;
  if v_ip >= p_ip_per_minute then return 'IP'; end if;
  select coalesce(sum(hits), 0) into v_session from event_rate_hits
   where kind = 'SESSION' and key_hash = p_session_hash and bucket > now() - interval '1 hour';
  if v_session >= p_session_per_hour then return 'SESSION'; end if;
  insert into event_rate_hits (kind, key_hash, bucket, hits) values ('IP', p_ip_hash, v_minute, 1), ('SESSION', p_session_hash, v_minute, 1)
  on conflict (kind, key_hash, bucket) do update set hits = event_rate_hits.hits + 1;
  return 'OK';
end $$;

revoke all on function event_rate_check(text, text, int, int) from public, anon, authenticated;
grant execute on function event_rate_check(text, text, int, int) to service_role;
