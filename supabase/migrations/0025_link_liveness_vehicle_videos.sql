-- M25 (Phase 3-3, 00 D-112 SOURCE_LINK_LIVENESS; backlog F8 link liveness, F10 video view for Lovable E4).
--   source_link_checks: one row per public source URL per run of scripts/ops/link-liveness.ts (the only place that
--     makes the outbound request; pages never do). Kinds: official price page, official specs page, photo source page,
--     photo license page. Outcome: OK (2xx/3xx), FAILED (404/410, host not found, connection refused: the page is
--     gone), UNVERIFIED (401/403/429, 5xx, timeouts: the site refused or did not answer an automated check, which
--     says nothing about the page). v_source_link_status exposes the latest outcome per URL as link_status; pages show
--     "출처 확인 중" next to a price / specs / photo whose source is FAILED. UNVERIFIED goes to the ops report only.
--   vehicle_videos: YouTube video or channel links per generation, normalized on write, public through
--     v_vehicle_videos only after a person checked and listed them (listed_at). No admin toggle yet (next ticket).

create table source_link_checks (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  url text not null check (url ~ '^https://'),
  kinds text[] not null check (kinds <@ array['PRICE', 'SPECS', 'PHOTO_SOURCE', 'PHOTO_LICENSE'] and cardinality(kinds) > 0),
  outcome text not null check (outcome in ('OK', 'FAILED', 'UNVERIFIED')),
  method text not null check (method in ('HEAD', 'GET')),
  http_status integer,
  error text,
  checked_at timestamptz not null default now()
);
create index source_link_checks_url_at on source_link_checks (url, checked_at desc);

alter table source_link_checks enable row level security;
revoke all on source_link_checks from anon;
create policy editor_select on source_link_checks for select to authenticated using (is_editor());

-- latest result per URL; no run ids, no error text
create view v_source_link_status as
select distinct on (c.url) c.url, c.outcome as link_status, c.checked_at
from source_link_checks c
order by c.url, c.checked_at desc;

create or replace function normalize_youtube_url(u text) returns text
language plpgsql immutable as $$
declare m text[]; s text := btrim(u);
begin
  m := regexp_match(s, '^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})(?:[&#].*)?$');
  if m is not null then return 'https://www.youtube.com/watch?v=' || m[1]; end if;
  m := regexp_match(s, '^https?://youtu\.be/([A-Za-z0-9_-]{11})(?:[?#].*)?$');
  if m is not null then return 'https://www.youtube.com/watch?v=' || m[1]; end if;
  m := regexp_match(s, '^https?://(?:www\.|m\.)?youtube\.com/shorts/([A-Za-z0-9_-]{11})(?:[/?#].*)?$');
  if m is not null then return 'https://www.youtube.com/watch?v=' || m[1]; end if;
  m := regexp_match(s, '^https?://(?:www\.|m\.)?youtube\.com/(@[A-Za-z0-9._-]{3,30})/?(?:[?#].*)?$');
  if m is not null then return 'https://www.youtube.com/' || m[1]; end if;
  m := regexp_match(s, '^https?://(?:www\.|m\.)?youtube\.com/channel/(UC[A-Za-z0-9_-]{22})/?(?:[?#].*)?$');
  if m is not null then return 'https://www.youtube.com/channel/' || m[1]; end if;
  return s;  -- anything else is left as is and fails the check below
end $$;

create table vehicle_videos (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null references generations (id),
  video_url text not null check (video_url ~ '^https://www\.youtube\.com/(watch\?v=[A-Za-z0-9_-]{11}|@[A-Za-z0-9._-]{3,30}|channel/UC[A-Za-z0-9_-]{22})$'),
  title text not null check (length(title) between 1 and 200),
  channel_name text not null check (length(channel_name) between 1 and 100),
  source_country text not null check (source_country in ('KR', 'INT')),
  checked_at timestamptz,
  checked_by uuid references users (id),
  listed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (generation_id, video_url),
  check ((checked_at is null) = (checked_by is null)),
  check (listed_at is null or checked_at is not null)
);

create or replace function vehicle_videos_normalize() returns trigger
language plpgsql as $$
begin
  new.video_url := normalize_youtube_url(new.video_url);
  return new;
end $$;
create trigger vehicle_videos_normalize before insert or update of video_url on vehicle_videos
  for each row execute function vehicle_videos_normalize();

alter table vehicle_videos enable row level security;
revoke all on vehicle_videos from anon;
create policy editor_select on vehicle_videos for select to authenticated using (is_editor());
create policy admin_all on vehicle_videos for all to authenticated using (is_admin()) with check (is_admin());

create view v_vehicle_videos as
select g.slug as generation_slug, v.video_url, v.title, v.channel_name, v.source_country
from vehicle_videos v
join generations g on g.id = v.generation_id
where v.listed_at is not null and g.listed_at is not null;

grant select on v_source_link_status, v_vehicle_videos to anon, authenticated;
